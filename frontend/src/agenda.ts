import { A11yModule } from '@angular/cdk/a11y';

import {
  Component,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  HostListener,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  api,
  ApiError,
  Change,
  labels,
  message,
  Occurrence,
  Sector,
  Status,
  User,
} from './api';
import { format, monthGrid, shiftMonth, today } from './dates';
@Component({
  selector: 'app-agenda',
  standalone: true,
  imports: [A11yModule, FormsModule, MatButtonModule],
  templateUrl: './agenda.html',
})
export class AgendaComponent implements OnChanges, OnInit, OnDestroy {
  @Input() view = 'calendar';
  @Input() manager = false;
  date = today();
  today = today();
  grid: string[] = [];
  entries: Occurrence[] = [];
  byDate = new Map<string, Occurrence[]>();
  sector = '';
  assignee = '';
  sectors: Sector[] = [];
  users: User[] = [];
  error = '';
  loading = true;
  timer?: ReturnType<typeof setInterval>;
  serial = 0;
  private queryKey = '';
  weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  states: Status[] = ['pending', 'done', 'blocked'];
  labels = labels;
  format = format;
  item: Occurrence | null = null;
  mode = '';
  reason = '';
  movedDate = '';
  time = '';
  history: Change[] = [];
  saving = false;
  feedback = '';
  previousFocus?: HTMLElement;
  ngOnChanges() {
    this.route();
  }
  ngOnInit() {
    if (this.manager) {
      Promise.all([api<Sector[]>('sectors'), api<User[]>('users')])
        .then(([s, u]) => {
          this.sectors = s;
          this.users = u;
        })
        .catch((e) => (this.error = message(e)));
    }
    this.timer = setInterval(() => void this.refresh(), 25000);
  }
  ngOnDestroy() {
    clearInterval(this.timer);
    this.serial++;
  }
  @HostListener('window:hashchange') route() {
    const day = location.hash.split('/')[1];
    if (
      day &&
      /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      Number.isFinite(Date.parse(day))
    )
      this.date = day;
    this.refresh();
  }
  async refresh() {
    const seq = ++this.serial;
    this.grid = monthGrid(this.date);
    const params = new URLSearchParams({
      from: this.view === 'day' ? this.date : this.grid[0],
      to: this.view === 'day' ? this.date : this.grid.at(-1)!,
    });
    if (this.sector) params.set('sectorId', this.sector);
    if (this.assignee) params.set('assigneeId', this.assignee);
    const queryKey = params.toString();
    if (queryKey !== this.queryKey) {
      this.queryKey = queryKey;
      this.entries = [];
      this.byDate.clear();
      this.item = null;
      this.error = '';
      this.loading = true;
    }
    try {
      const rows = await api<Occurrence[]>('occurrences?' + params);
      if (seq !== this.serial) return;
      this.entries = rows;
      this.byDate = new Map();
      for (const row of rows) {
        const group = this.byDate.get(row.date) || [];
        group.push(row);
        this.byDate.set(row.date, group);
      }
      this.error = '';
    } catch (e) {
      if (seq === this.serial) {
        this.error = message(e);
        this.entries = [];
        this.byDate.clear();
      }
    } finally {
      if (seq === this.serial) this.loading = false;
    }
  }
  go(delta: number) {
    let target = shiftMonth(this.date, delta);
    if (this.view === 'day') {
      const d = new Date(this.date + 'T12:00:00Z');
      d.setUTCDate(d.getUTCDate() + delta);
      target = d.toISOString().slice(0, 10);
    }
    this.navigate(target);
  }
  navigate(day: string) {
    location.hash = this.view + '/' + day;
  }
  historyTime(value: string) {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Sao_Paulo',
    }).format(new Date(value));
  }
  group(status: Status) {
    return this.entries.filter((o) => o.status === status);
  }
  async open(o: Occurrence, mode: string) {
    this.previousFocus = document.activeElement as HTMLElement;
    this.item = o;
    this.mode = mode;
    this.reason = '';
    this.movedDate = o.date;
    this.time = o.time;
    this.feedback = '';
    this.history = [];
    if (mode === 'history') {
      try {
        const rows = await api<Change[]>('occurrences/' + o.id + '/history');
        if (this.item?.id === o.id) this.history = rows;
      } catch (e) {
        this.feedback = message(e);
      }
    }
  }
  close() {
    if (!this.saving) {
      this.item = null;
      setTimeout(() => this.previousFocus?.focus());
    }
  }
  async act(o: Occurrence, action: string) {
    if (this.saving) return;
    this.saving = true;
    this.feedback = '';
    this.error = '';
    try {
      const path = 'occurrences/' + o.id;
      if (action === 'move') {
        await api(path, 'PATCH', {
          version: o.version,
          date: this.movedDate,
          time: this.time,
        });
      } else if (action === 'cancel') {
        await api(path, 'DELETE', { version: o.version });
      } else {
        await api(path + '/status', 'PATCH', {
          status: action,
          version: o.version,
          reason: action === 'blocked' ? this.reason.trim() : undefined,
        });
      }
      this.item = null;
      await this.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        this.item = null;
        await this.refresh();
        this.error =
          'A ocorrência foi atualizada. Confira o estado atual antes de tentar novamente.';
      } else if (this.item) {
        this.feedback = message(e);
      } else {
        this.error = message(e);
      }
    } finally {
      this.saving = false;
    }
  }
}
