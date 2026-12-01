import { Component, signal, HostListener, OnInit } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { api, User, message } from './api';
import { AgendaComponent } from './agenda';
import { AdminComponent } from './admin';
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, MatButtonModule, AgendaComponent, AdminComponent],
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
  page = 'calendar';
  drawer = false;
  nav = [
    ['calendar', 'Calendário', '▦'],
    ['day', 'Quadro diário', '☷'],
    ['routines', 'Rotinas', '↻'],
    ['users', 'Pessoas', '♙'],
    ['sectors', 'Setores', '▤'],
  ];
  get links() {
    return this.user()?.role === 'manager' ? this.nav : this.nav.slice(0, 2);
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
    this.page = this.links.some((l) => l[0] === key) ? key : 'calendar';
    this.drawer = false;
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
      location.hash = 'calendar';
    } catch (e) {
      this.error = message(e);
    }
  }
}
bootstrapApplication(App, { providers: [provideAnimations()] });
