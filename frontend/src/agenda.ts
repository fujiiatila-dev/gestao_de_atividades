import { A11yModule } from '@angular/cdk/a11y';
import { NgTemplateOutlet } from '@angular/common';

import {
  Component,
  Input,
  Output,
  EventEmitter,
  SimpleChanges,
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
  WorkHours,
} from './api';
import { format, monthGrid, shiftDay, shiftMonth, today, weekGrid, weekLabel } from './dates';
@Component({
  selector: 'app-agenda',
  standalone: true,
  imports: [A11yModule, FormsModule, MatButtonModule, NgTemplateOutlet],
  templateUrl: './agenda.html',
})
export class AgendaComponent implements OnChanges, OnInit, OnDestroy {
  @Input() view = 'calendar';
  @Input() manager = false;
  @Input() showCalendarControls = false;
  @Input() drawerOpen = false;
  @Output() returnToMenu = new EventEmitter<void>();
  date = today();
  today = today();
  grid: string[] = [];
  calendarMode: 'month' | 'week' = 'month';
  byHour = new Map<string, Occurrence[]>();
  workHours: WorkHours = { start: '07:00', end: '19:00' };
  draftHours: WorkHours = { ...this.workHours };
  editingHours = false;
  savingHours = false;
  hoursError = '';
  hoursNotice = '';
  showOutsideHours = false;
  private hoursRequest = 0;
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
  ngOnChanges(changes: SimpleChanges) {
    if (changes['view']) this.route();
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
    this.hoursRequest++;
  }
  @HostListener('window:hashchange') route() {
    const [, day, mode] = location.hash.split('/');
    this.calendarMode = mode === 'week' ? 'week' : 'month';
    if (
      day &&
      /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      Number.isFinite(Date.parse(day))
    )
      this.date = day;
    if (this.view === 'calendar') void this.loadWorkHours();
    this.refresh();
  }
  private async loadWorkHours() {
    if (this.savingHours) return;
    const request = ++this.hoursRequest;
    try {
      const hours = await api<WorkHours>('work-hours');
      if (request === this.hoursRequest) this.workHours = hours;
    } catch (failure) {
      if (request === this.hoursRequest) this.hoursError = message(failure);
    }
  }
  editWorkHours() {
    this.draftHours = { ...this.workHours };
    this.hoursNotice = '';
    this.hoursError = '';
    this.editingHours = true;
  }
  async saveWorkHours() {
    if (this.savingHours) return;
    if (!this.draftHours.start || this.draftHours.start >= this.draftHours.end) {
      this.hoursError = 'O fim do expediente deve ser após o início.';
      return;
    }
    this.hoursRequest++;
    this.savingHours = true;
    this.hoursError = '';
    try {
      this.workHours = await api<WorkHours>('work-hours', 'PUT', this.draftHours);
      this.showOutsideHours = false;
      this.editingHours = false;
      this.hoursNotice = 'Expediente atualizado.';
    } catch (failure) {
      this.hoursError = message(failure);
    } finally {
      this.savingHours = false;
    }
  }
  private outsideHours(row: Occurrence) {
    return row.time < this.workHours.start || row.time >= this.workHours.end;
  }
  get outsideCount() {
    return this.entries.filter(row => this.outsideHours(row)).length;
  }
  weekEntries(day: string, hour?: number) {
    const rows = (hour === undefined ? this.byDate.get(day) : this.byHour.get(day + '/' + hour)) ?? [];
    return this.showOutsideHours ? rows : rows.filter(row => !this.outsideHours(row));
  }
  get weekHours() {
    let first = Number(this.workHours.start.slice(0, 2));
    let last = Number(this.workHours.end.slice(0, 2)) - Number(this.workHours.end.endsWith(':00'));
    if (this.showOutsideHours) {
      for (const row of this.entries) {
        const hour = Number(row.time.slice(0, 2));
        first = Math.min(first, hour);
        last = Math.max(last, hour);
      }
    }
    return Array.from({ length: last - first + 1 }, (_, offset) => first + offset);
  }
  async refresh() {
    const seq = ++this.serial;
    this.grid = this.calendarMode === 'week' ? weekGrid(this.date) : monthGrid(this.date);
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
      this.byHour.clear();
      this.item = null;
      this.error = '';
      this.loading = true;
    }
    try {
      const rows = await api<Occurrence[]>('occurrences?' + params);
      if (seq !== this.serial) return;
      this.entries = rows;
      this.byDate = new Map();
      this.byHour = new Map();
      for (const row of rows) {
        const group = this.byDate.get(row.date) || [];
        group.push(row);
        this.byDate.set(row.date, group);
        if (this.calendarMode === 'week') {
          const hour = Number(row.time.slice(0, 2));
          const key = row.date + '/' + hour;
          const slot = this.byHour.get(key) ?? [];
          slot.push(row);
          this.byHour.set(key, slot);
        }
      }
      this.error = '';
    } catch (e) {
      if (seq === this.serial) {
        this.error = message(e);
        this.entries = [];
        this.byDate.clear();
        this.byHour.clear();
      }
    } finally {
      if (seq === this.serial) this.loading = false;
    }
  }
  go(delta: number) {
    if (this.view === 'day') {
      this.navigate(shiftDay(this.date, delta));
    } else if (this.calendarMode === 'week') {
      this.navigate(shiftDay(this.date, delta * 7));
    } else {
      this.navigate(shiftMonth(this.date, delta));
    }
  }
  calendarHref(mode: 'month' | 'week', day = this.date) {
    return '#calendar/' + day + (mode === 'week' ? '/week' : '');
  }
  navigate(day: string) {
    location.hash = this.view === 'day' ? '#day/' + day : this.calendarHref(this.calendarMode, day);
  }
  get periodLabel() {
    if (this.view === 'day') return format(this.date, { day: 'numeric', month: 'long' });
    if (this.calendarMode === 'week' && this.grid.length) return weekLabel(this.grid[0], this.grid[6]);
    return format(this.date, { month: 'long', year: 'numeric' });
  }
  hourLabel(hour: number) {
    return String(hour).padStart(2, '0') + ':00';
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
