import { Injectable, computed, inject, signal } from '@angular/core';
import { AlertRepository } from '../api/alert-repository';
import { IconName } from '../../shared/ui/icon/icon.component';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { validationDetail } from '../../shared/utils/problem-detail';
import { AuthService } from './auth.service';

/** One action of the signed-in user's account. */
export interface AccountAction {
  readonly label: string;
  readonly icon: IconName;
  readonly disabled: boolean;
  readonly run: () => void;
}

/**
 * The account actions: password, test notification, sign-out. The sidebar's account menu (wide screens) and the
 * Modules page (small screens) show the same list; the shell shows the panels that they open.
 */
@Injectable({ providedIn: 'root' })
export class AccountActionsService {
  private readonly auth = inject(AuthService);
  private readonly alerts = inject(AlertRepository);
  private readonly toasts = inject(ToastService);

  readonly changingPassword = signal(false);
  readonly confirmingSignOutOthers = signal(false);
  readonly sendingTestPush = signal(false);

  readonly actions = computed<readonly AccountAction[]>(() => [
    {
      label: 'Change password',
      icon: 'key',
      disabled: false,
      run: () => this.changingPassword.set(true),
    },
    // A read-only user (T60) cannot send it.
    ...(this.auth.canWrite()
      ? [
          {
            label: 'Test push notification',
            icon: 'bell' as const,
            disabled: this.sendingTestPush(),
            run: () => this.sendTestPush(),
          },
        ]
      : []),
    {
      label: 'Sign out other devices',
      icon: 'devices',
      disabled: false,
      run: () => this.confirmingSignOutOthers.set(true),
    },
    { label: 'Sign out', icon: 'log-out', disabled: false, run: () => this.signOut() },
  ]);

  /** Sends one test notification to the ntfy topic of the server (Alerts:Push), to check the phone gets it. */
  sendTestPush(): void {
    this.sendingTestPush.set(true);
    this.alerts.sendTestPush().subscribe({
      next: () => {
        this.sendingTestPush.set(false);
        this.toasts.success('Sent a test notification. Look for it in the ntfy app.');
      },
      error: (error: unknown) => {
        this.sendingTestPush.set(false);
        this.toasts.error(validationDetail(error, 'Could not send the test notification.'));
      },
    });
  }

  passwordChanged(): void {
    this.changingPassword.set(false);
    this.toasts.success('Password changed. Other devices were signed out.');
  }

  signOutOtherDevices(): void {
    this.confirmingSignOutOthers.set(false);
    this.auth.signOutOtherDevices().subscribe({
      next: ({ count }) =>
        this.toasts.success(
          count === 0
            ? 'No other devices were signed in'
            : `Signed out ${count} other ${count === 1 ? 'session' : 'sessions'}`,
        ),
      error: () => this.toasts.error('Could not sign out the other devices. Try again.'),
    });
  }

  signOut(): void {
    this.auth.logout().subscribe({
      error: () => this.toasts.error('Could not sign out. Try again.'),
    });
  }
}
