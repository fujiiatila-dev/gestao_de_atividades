import { Component, signal, HostListener, OnInit } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { api, User, message } from './api';
import { AgendaComponent } from './agenda';
import { AdminComponent } from './admin';
import { OverviewComponent } from './overview';
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, MatButtonModule, AgendaComponent, AdminComponent, OverviewComponent],
  templateUrl: './shell.html',
})
class App implements OnInit {
  user = signal<User | null>(null);
  loading = signal(true);
  busy = false;
  error = '';
  email = '';
  password = '';
  next = '';
  page = 'day';
  drawer = false;
  calendarMenu = true;
  get focusedCalendar() {
    return this.page === 'calendar' && this.calendarMenu;
  }
  get calendarLocation() {
    return location.hash || '#calendar';
  }
  nav = [
    ['users', 'Pessoas', '♙'],
    ['overview', 'Minhas tarefas', '☷'],
    ['calendar', 'Calendário', '▦'],
    ['day', 'Quadro diário', '☷'],
    ['routines', 'Rotinas', '↻'],
    ['sectors', 'Setores', '▤'],
  ];
  get links() {
    return this.user()?.role === 'manager'
      ? this.nav.filter(([key]) => key !== 'overview')
      : this.nav.filter(([key]) => ['overview', 'calendar', 'day'].includes(key));
  }
  get heading() {
    return this.nav.find((x) => x[0] === this.page)?.[1];
  }
  async ngOnInit() {
    try {
      this.user.set(await api<User>('auth/session'));
      this.route();
    } catch (e) {
      if (!(e instanceof Error && 'status' in e && e.status === 401))
        this.error = message(e);
    } finally {
      this.loading.set(false);
    }
  }
  @HostListener('window:expired') expired() {
    this.user.set(null);
    this.password = '';
    this.error = 'Sua sessão terminou. Entre novamente.';
  }
  @HostListener('window:hashchange') route() {
    const key = location.hash.slice(1).split('/')[0];
    const home = this.user()?.role === 'manager' ? 'users' : 'overview';
    const next = this.links.some((link) => link[0] === key) ? key : home;
    if (next === 'calendar' && this.page !== next) this.calendarMenu = true;
    this.page = next;
    this.drawer = false;
  }
  selectNavigation(key: string) {
    if (key === 'calendar') this.calendarMenu = true;
    this.close();
  }
  showMainMenu() {
    this.calendarMenu = false;
  }
  @HostListener('document:keydown.escape') close() {
    this.drawer = false;
  }
  async submit() {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    try {
      if (this.user()?.mustChangePassword) {
        await api('auth/password', 'POST', {
          currentPassword: this.password,
          newPassword: this.next,
        });
        this.user.set(await api<User>('auth/session'));
      } else {
        this.user.set(
          await api<User>('auth/login', 'POST', {
            email: this.email,
            password: this.password,
          }),
        );
      }
      this.password = '';
      this.next = '';
      this.route();
    } catch (e) {
      this.error = message(e);
    } finally {
      this.busy = false;
    }
  }
  async logout() {
    try {
      await api('auth/logout', 'POST');
      this.user.set(null);
      this.error = '';
      this.drawer = false;
      this.calendarMenu = true;
      location.hash = '';
    } catch (e) {
      this.error = message(e);
    }
  }
}
bootstrapApplication(App, { providers: [provideAnimations()] });
