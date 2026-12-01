import { Component, Input, OnChanges, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { api, message, Routine, Sector, User, Role } from './api';
import { today } from './dates';
const fresh = (): Routine => ({
  id: '',
  title: '',
  instruction: '',
  sectorId: '',
  assigneeId: '',
  time: '07:00',
  startDate: today(),
  weekdays: [],
  weekdayAssignees: {},
  active: true,
});
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [FormsModule, A11yModule],
  templateUrl: './admin.html',
})
export class AdminComponent implements OnChanges {
  @Input() page = 'routines';
  users: User[] = [];
  sectors: Sector[] = [];
  routines: Routine[] = [];
  form = '';
  r = fresh();
  name = '';
  email = '';
  role: Role = 'collaborator';
  password = '';
  uid = '';
  weekly = false;
  error = '';
  notice = '';
  busy = false;
  days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  serial = 0;
  get title() {
    return this.page === 'users'
      ? 'Pessoas'
      : this.page === 'sectors'
        ? 'Setores'
        : 'Rotinas';
  }
  get createLabel() {
    return this.page === 'users'
      ? 'Nova pessoa'
      : this.page === 'sectors'
        ? 'Novo setor'
        : 'Nova rotina';
  }
  ngOnChanges() {
    this.form = '';
    this.error = '';
    this.notice = '';
    this.load();
    this.route();
  }
  @HostListener('window:hashchange') route() {
    if (location.hash === '#routines/new' && this.page === 'routines')
      this.open();
  }
  async load() {
    const seq = ++this.serial;
    try {
      const [users, sectors, routines] = await Promise.all([
        api<User[]>('users'),
        api<Sector[]>('sectors'),
        api<Routine[]>('routines'),
      ]);
      if (seq === this.serial) {
        this.users = users;
        this.sectors = sectors;
        this.routines = routines;
      }
    } catch (e) {
      this.error = message(e);
    }
  }
  open(r?: Routine) {
    this.error = '';
    this.notice = '';
    this.name = '';
    this.email = '';
    this.role = 'collaborator';
    this.password = '';
    this.r = r ? { ...r, weekdays: [...r.weekdays], weekdayAssignees: { ...r.weekdayAssignees } } : fresh();
    this.weekly = !!this.r.weekdays.length;
    this.form = this.page;
  }
  reset(u: User) {
    this.uid = u.id;
    this.name = u.name;
    this.password = '';
    this.form = 'reset';
    this.notice = '';
    this.error = '';
  }
  close() {
    if (this.busy) return;
    this.form = '';
    if (location.hash === '#routines/new') location.hash = 'routines';
  }
  day(i: number) {
    this.r.weekdays = this.r.weekdays.includes(i)
      ? this.r.weekdays.filter((x) => x !== i)
      : [...this.r.weekdays, i].sort();
  }
  person(id: string) {
    return this.users.find((u) => u.id === id)?.name || '—';
  }
  sector(id: string) {
    return this.sectors.find((s) => s.id === id)?.name || '—';
  }
  pattern(r: Routine) {
    return r.weekdays.length
      ? r.weekdays.map((i) => this.days[i] + ': ' + this.person(r.weekdayAssignees?.[i] || r.assigneeId)).join(' · ')
      : r.startDate.split('-').reverse().join('/') + ' · ' + this.person(r.assigneeId);
  }
  async save() {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    try {
      switch (this.form) {
        case 'reset':
          await api('users/' + this.uid + '/reset', 'POST', {
            password: this.password,
          });
          break;
        case 'users':
          await api('users', 'POST', {
            name: this.name,
            email: this.email,
            password: this.password,
            role: this.role,
          });
          break;
        case 'sectors':
          await api('sectors', 'POST', { name: this.name });
          break;
        case 'disable':
          await api('routines/' + this.r.id, 'DELETE');
          break;
        default: {
          const r = this.r;
          const data = {
            title: r.title,
            instruction: r.instruction,
            time: r.time,
            startDate: r.startDate,
            assigneeId: r.assigneeId,
            sectorId: r.sectorId,
            weekdays: this.weekly ? r.weekdays : [],
            weekdayAssignees: Object.fromEntries(
              (this.weekly ? r.weekdays : [])
                .filter((day) => r.weekdayAssignees[day])
                .map((day) => [day, r.weekdayAssignees[day]]),
            ),
          };
          await api(
            r.id ? 'routines/' + r.id : 'routines',
            r.id ? 'PUT' : 'POST',
            data,
          );
        }
      }
      this.form = '';
      this.password = '';
      this.notice = 'Alteração salva.';
      if (location.hash === '#routines/new') location.hash = 'routines';
      await this.load();
    } catch (e) {
      this.error = message(e);
    } finally {
      this.busy = false;
    }
  }
}
