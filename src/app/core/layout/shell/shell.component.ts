import { ChangeDetectionStrategy, Component, HostListener, inject, signal } from '@angular/core';
import {
  NavigationEnd,
  NavigationSkipped,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { ThemeService } from '../../theme/theme.service';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { LogoComponent } from '../../../shared/ui/logo/logo.component';
import { BottomBarComponent } from '../bottom-bar/bottom-bar.component';
import { ModalComponent } from '../../../shared/ui/modal/modal.component';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { AuthService } from '../../auth/auth.service';
import { ChangePasswordFormComponent } from '../../../features/account/change-password-form.component';
import { ConfirmDialogComponent } from '../../../shared/ui/confirm-dialog/confirm-dialog.component';
import {
  ImportSummary,
  StatementImportComponent,
  describeImport,
} from '../../../features/transactions/statement-import/statement-import.component';
import { TransactionAddPanel } from '../../../features/transactions/transaction-add-panel/transaction-add-panel';
import { transactionLink } from '../../../features/transactions/transaction-list/transaction-list-query';
import { TransactionOutputDto } from '../../models/outputs/transaction-output-dto';
import { DataChangesService } from '../../data/data-changes.service';
import { StatementImportLauncher } from '../../data/statement-import-launcher.service';
import { TransactionAddLauncher } from '../../data/transaction-add-launcher.service';
import { DocumentRepository } from '../../api/document-repository';
import { AccountAction, AccountActionsService } from '../../auth/account-actions.service';
import { LISTED_MODULES, SIDEBAR_MENU, TIMELINE } from '../../modules/module-registry';
import { TaskCountsService } from '../../data/task-counts.service';
import { amountsHidden, toggleAmountsHidden } from '../../../shared/utils/privacy';

const COLLAPSED_STORAGE_KEY = 'sidebar-collapsed';

/**
 * The app frame. On wide screens the main menu (Today, Calendar, Add, Search), the modules and the account are in a
 * sidebar, collapsible to icons. Small screens have the main menu as a bottom bar; its Modules page lists the modules
 * and the account actions. A module brings its own sub-menu (Money: the finance pages).
 */
@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    IconComponent,
    LogoComponent,
    BottomBarComponent,
    ModalComponent,
    ChangePasswordFormComponent,
    ConfirmDialogComponent,
    StatementImportComponent,
    TransactionAddPanel,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  protected readonly theme = inject(ThemeService);
  protected readonly auth = inject(AuthService);
  protected readonly amountsHidden = amountsHidden;
  protected readonly toggleAmountsHidden = toggleAmountsHidden;
  private readonly toasts = inject(ToastService);

  readonly mainMenu = SIDEBAR_MENU;
  readonly modules = LISTED_MODULES;
  readonly timeline = TIMELINE;
  /** Password, test notification and sign-out, with their panels (below the page). */
  protected readonly account = inject(AccountActionsService);

  readonly collapsed = signal(readFlag(COLLAPSED_STORAGE_KEY));
  /** The small menu of the account (password, sign-out). */
  readonly accountMenuOpen = signal(false);
  /** The import panel opens from Money and Capture; the shell shows it over any page. */
  protected readonly importer = inject(StatementImportLauncher);
  /** "Add transaction" opens from Capture and the Transactions page; the shell shows it over any page too. */
  protected readonly adder = inject(TransactionAddLauncher);
  private readonly documents = inject(DocumentRepository);
  protected readonly dataChanges = inject(DataChangesService);
  /** The overdue count on the Tasks entry. It loads again after each data change. */
  protected readonly overdueTasks = inject(TaskCountsService).overdue;

  constructor() {
    // Close the account menu after navigating.
    inject(Router)
      .events.pipe(
        // Skipped too: the link to the page already open navigates nowhere, but the menu was still tapped.
        filter((event) => event instanceof NavigationEnd || event instanceof NavigationSkipped),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.accountMenuOpen.set(false));
  }

  /** A click outside the account closes its menu. */
  @HostListener('document:click', ['$event'])
  closeAccountMenu(event: MouseEvent): void {
    if (!(event.target as Element | null)?.closest?.('.account')) this.accountMenuOpen.set(false);
  }

  /** Escape closes the account menu, wherever the focus is. */
  @HostListener('document:keydown.escape')
  closeAccountMenuOnEscape(): void {
    this.accountMenuOpen.set(false);
  }

  /** The first letter of the user name, for the avatar. */
  initial(name: string): string {
    return (name.trim()[0] ?? '?').toUpperCase();
  }

  runAccountAction(action: AccountAction): void {
    this.accountMenuOpen.set(false);
    action.run();
  }

  onImported(summary: ImportSummary): void {
    this.importer.close();
    this.dataChanges.changed();
    this.toasts.success(describeImport(summary));
  }

  onTransactionAdded(added: TransactionOutputDto): void {
    const documentId = this.adder.prefill()?.documentId;
    this.adder.close();
    this.adder.lastAdded.set({ date: added.date, accountId: added.accountId });
    const done = (linked: boolean) => {
      this.dataChanges.changed();
      this.toasts.success(
        `Added “${added.description}” to ${added.accountName}${linked ? ', with the receipt' : ''}`,
        { label: 'View', ...transactionLink(added.id) },
      );
    };
    if (!documentId) {
      done(false);
      return;
    }
    // T100: the transaction came from a receipt: the receipt links to it.
    this.documents.linkTransaction(documentId, added.id).subscribe({
      next: () => done(true),
      error: () => {
        done(false);
        this.toasts.error('The transaction was added, but the receipt could not be linked to it.');
      },
    });
  }

  toggleCollapsed(): void {
    this.collapsed.update((value) => !value);
    try {
      localStorage.setItem(COLLAPSED_STORAGE_KEY, String(this.collapsed()));
    } catch {
      // Not remembered when storage is unavailable.
    }
  }
}

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}
