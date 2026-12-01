import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { api, message, Occurrence, Status, User } from './api';
import { format, shiftDay, today } from './dates';

type Counts = Record<Status, number>;
const emptyCounts = (): Counts => ({ pending: 0, done: 0, blocked: 0 });
const total = (counts: Counts) => counts.pending + counts.done + counts.blocked;

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './overview.html',
})
export class OverviewComponent implements OnInit, OnDestroy {
  @Input() manager = false;
  end = today();
  start = shiftDay(this.end, -6);
  assignee = '';
  users: User[] = [];
  loading = true;
  error = '';
  usersError = '';
  counts = emptyCounts();
  byPerson = new Map<string, Counts>();
  timeline: { label: string; counts: Counts }[] = [];
  maxBucket = 1;
  byMonth = false;
  private request = 0;
  private timer?: ReturnType<typeof setInterval>;
  private lastQuery = '';
  readonly statuses: { key: Status; label: string }[] = [
    { key: 'done', label: 'Concluídas' },
    { key: 'pending', label: 'Pendentes' },
    { key: 'blocked', label: 'Impedidas' },
  ];
  readonly total = total;

  ngOnInit() {
    if (this.manager) {
      api<User[]>('users').then(users => { this.users = users; })
        .catch(error => { this.usersError = message(error); });
    }
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), 25000);
  }

  ngOnDestroy() {
    clearInterval(this.timer);
    this.request++;
  }

  get rangeError() {
    if (!this.start || !this.end) return 'Informe as duas datas.';
    if (this.start > this.end) return 'A data inicial deve vir antes da final.';
    if ((Date.parse(this.end) - Date.parse(this.start)) / 86400000 > 366)
      return 'Selecione um período de até 367 dias.';
    return '';
  }

  async refresh() {
    const request = ++this.request;
    if (this.rangeError) return;
    const params = new URLSearchParams({ from: this.start, to: this.end });
    if (this.manager && this.assignee) params.set('assigneeId', this.assignee);
    const query = params.toString();
    if (this.lastQuery !== query) {
      this.lastQuery = query;
      this.loading = true;
      this.error = '';
    }
    try {
      const rows = await api<Occurrence[]>('occurrences?' + query);
      if (request !== this.request) return;
      this.summarize(rows);
      this.error = '';
    } catch (error) {
      if (request === this.request) this.error = message(error);
    } finally {
      if (request === this.request) this.loading = false;
    }
  }

  private summarize(rows: Occurrence[]) {
    const counts = emptyCounts();
    const buckets = new Map<string, Counts>();
    const byPerson = new Map<string, Counts>();
    this.byMonth = (Date.parse(this.end) - Date.parse(this.start)) / 86400000 >= 31;
    for (const row of rows) {
      const key = this.byMonth ? row.date.slice(0, 7) + '-01' : row.date;
      const time = buckets.get(key) ?? emptyCounts();
      time[row.status]++;
      buckets.set(key, time);
      counts[row.status]++;
      for (const id of row.assigneeIds ?? [row.assigneeId]) {
        const person = byPerson.get(id) ?? emptyCounts();
        person[row.status]++;
        byPerson.set(id, person);
      }
    }
    this.counts = counts;
    this.byPerson = byPerson;
    this.maxBucket = Math.max(1, ...Array.from(buckets.values(), total));
    this.timeline = [...buckets].sort(([a], [b]) => a.localeCompare(b)).map(([date, counts]) => ({
      label: format(date, this.byMonth ? { month: 'short', year: 'numeric' } : { day: '2-digit', month: '2-digit' }),
      counts,
    }));
  }
}
