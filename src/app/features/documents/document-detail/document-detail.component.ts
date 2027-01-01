import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, forkJoin, map, of, shareReplay, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { DocumentRepository } from '../../../core/api/document-repository';
import { GicRepository } from '../../../core/api/gic-repository';
import { TransactionRepository } from '../../../core/api/transaction-repository';
import { DataChangesService } from '../../../core/data/data-changes.service';
import {
  DocumentDto,
  DocumentFileDto,
  DocumentLinkDto,
  MONEY_GIC_LINK,
  MONEY_TRANSACTION_LINK,
} from '../../../core/models/outputs/document-output-dto';
import { GicStatus } from '../../../core/models/enums/gic';
import { GicOutputDto } from '../../../core/models/outputs/gic-output-dto';
import { HOME_ITEM_LINK } from '../../../core/models/outputs/home-output-dto';
import { PEOPLE_PERSON_LINK } from '../../../core/models/outputs/people-output-dto';
import { TransactionOutputDto } from '../../../core/models/outputs/transaction-output-dto';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { ConfirmDialogComponent } from '../../../shared/ui/confirm-dialog/confirm-dialog.component';
import { EditConflictComponent } from '../../../shared/ui/edit-conflict/edit-conflict.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state/error-state.component';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { MenuComponent } from '../../../shared/ui/menu/menu.component';
import { SkeletonComponent } from '../../../shared/ui/skeleton/skeleton.component';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { formatDay } from '../../../shared/utils/format';
import { formatRate, kindLabel } from '../../../shared/utils/gic-labels';
import { isConflict } from '../../../shared/utils/problem-detail';
import { keptValueOf } from '../../../shared/utils/resource-value';
import { transactionLink } from '../../transactions/transaction-list/transaction-list-query';
import {
  DocumentDetailsFieldsComponent,
  DocumentDetailsForm,
  createDetailsForm,
  detailsOf,
} from '../document-details-fields/document-details-fields.component';
import { TransactionPickerComponent } from '../transaction-picker/transaction-picker.component';
import { DocumentSuggestionsComponent } from '../document-suggestions/document-suggestions.component';
import { DocumentTasksComponent } from '../../tasks/document-tasks/document-tasks.component';
import { LinkedItemsComponent } from '../../home/linked-items/linked-items.component';
import { LinkedPeopleComponent } from '../../people/linked-people/linked-people.component';
import {
  DOCUMENT_POLLING,
  changeError,
  daysUntil,
  expiryText,
  fileIcon,
  formatSize,
  previewKind,
} from '../documents';

/** The links that the "Money" part of the links shows: all but the Home items and the people (own sections). */
function notHomeItem(link: DocumentLinkDto): boolean {
  return link.kind !== HOME_ITEM_LINK && link.kind !== PEOPLE_PERSON_LINK;
}

/** A link as the page shows it: a transaction (found, deleted, or not found), a GIC, or another kind as plain text. */
export interface LinkView {
  link: DocumentLinkDto;
  /** For a transaction link: the transaction, or null when finance does not know it. */
  transaction?: TransactionOutputDto | null;
  /** For a GIC link: the GIC, or null when finance does not know it. */
  gic?: GicOutputDto | null;
}

/**
 * One document: its details (edit them), its files (view and download), the text read from them, its links to
 * transactions, and delete. While the text is still being read, the page loads the document again every few seconds.
 */
@Component({
  selector: 'app-document-detail',
  imports: [
    RouterLink,
    MoneyPipe,
    ConfirmDialogComponent,
    EditConflictComponent,
    DocumentDetailsFieldsComponent,
    DocumentTasksComponent,
    DocumentSuggestionsComponent,
    ErrorStateComponent,
    LinkedItemsComponent,
    LinkedPeopleComponent,
    IconComponent,
    MenuComponent,
    SkeletonComponent,
    TransactionPickerComponent,
  ],
  templateUrl: './document-detail.component.html',
  styleUrl: './document-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentDetailComponent {
  private readonly repository = inject(DocumentRepository);
  private readonly transactions = inject(TransactionRepository);
  private readonly gicRepository = inject(GicRepository);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  private readonly dataChanges = inject(DataChangesService);
  private readonly polling = inject(DOCUMENT_POLLING);
  /** A read-only user (T60) gets no edit, delete, OCR retry, link or unlink. */
  readonly canWrite = inject(AuthService).canWrite;

  readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('id') ?? '')), {
    initialValue: '',
  });
  /** Goes up to load the document again (after a change, or to poll). */
  private readonly version = signal(0);

  readonly documentResource = rxResource({
    params: () => ({ id: this.id(), version: this.version() }),
    stream: ({ params }) => this.repository.get(params.id),
  });
  /** The last answer stays while the next one loads, so a poll does not flash the page. */
  readonly document = keptValueOf(this.documentResource);
  readonly notFound = computed(() => {
    const error = this.documentResource.error();
    return error instanceof HttpErrorResponse && error.status === 404;
  });

  /** When the page started to wait for the text, or null when it does not wait. */
  private readonly waitingSince = signal<number | null>(null);
  /** The text took longer than the polling allows: the page stops asking. */
  readonly stoppedPolling = signal(false);

  readonly editing = signal(false);
  readonly form = signal<DocumentDetailsForm | null>(null);
  readonly busy = signal(false);
  readonly confirmingDelete = signal(false);
  readonly unlinking = signal<LinkView | null>(null);
  readonly picking = signal(false);

  /**
   * The links of this section: all but the Home items, which show in their own section. The same list again (a poll)
   * is not a change, so finance is not asked again.
   */
  private readonly links = computed(() => this.document()?.links.filter(notHomeItem), {
    equal: (a, b) => a?.map((l) => l.id).join() === b?.map((l) => l.id).join(),
  });

  /** The links, each with its transaction. Finance is asked once for each linked transaction. */
  readonly linkViews = rxResource({
    params: () => {
      const links = this.links();
      return links ? { links } : undefined;
    },
    stream: ({ params }) =>
      params.links.length === 0
        ? of([] as LinkView[])
        : forkJoin(params.links.map((link) => this.viewOf(link))),
  });
  /** The number of links in the "Money" part. */
  readonly linkCount = computed(() => this.links()?.length ?? 0);
  private readonly tasks = viewChild<DocumentTasksComponent>('tasks');
  private readonly items = viewChild<LinkedItemsComponent>('items');
  private readonly people = viewChild<LinkedPeopleComponent>('people');
  /** No link of any kind, once every part has loaded. */
  readonly nothingLinked = computed(
    () =>
      this.linkCount() === 0 &&
      [this.tasks(), this.items(), this.people()].every((part) => part?.list()?.length === 0),
  );
  readonly linkedTransactionIds = computed(() =>
    (this.document()?.links ?? [])
      .filter((link) => link.kind === MONEY_TRANSACTION_LINK)
      .map((link) => link.targetId),
  );

  readonly size = formatSize;
  readonly icon = fileIcon;
  readonly preview = previewKind;
  private readonly sanitizer = inject(DomSanitizer);
  /**
   * The PDF previews (T62), by file id: the file's own same-origin address (nginx lets only document files be framed).
   * Made once per document, so the frames do not load again on each change.
   */
  readonly pdfUrls = computed(() => {
    const doc = this.document();
    const urls = new Map<string, SafeResourceUrl>();
    for (const file of doc?.files ?? []) {
      if (previewKind(file) === 'pdf') {
        urls.set(file.id, this.sanitizer.bypassSecurityTrustResourceUrl(this.fileUrl(file, true)));
      }
    }
    return urls;
  });

  constructor() {
    // Poll while the text is read: every few seconds, up to the limit.
    const destroyRef = inject(DestroyRef);
    let timer: ReturnType<typeof setTimeout> | undefined;
    destroyRef.onDestroy(() => clearTimeout(timer));
    effect(() => {
      const document = this.document();
      const loading = this.documentResource.isLoading();
      untracked(() => {
        clearTimeout(timer);
        if (!document || loading || document.ocrStatus !== 'Pending') {
          if (document && document.ocrStatus !== 'Pending') this.waitingSince.set(null);
          return;
        }
        const since = this.waitingSince() ?? Date.now();
        this.waitingSince.set(since);
        if (Date.now() - since >= this.polling.maxMs) {
          this.stoppedPolling.set(true);
          return;
        }
        timer = setTimeout(() => this.version.update((v) => v + 1), this.polling.intervalMs);
      });
    });
  }

  thumbnailUrl(file: DocumentFileDto): string {
    return this.repository.thumbnailUrl(this.id(), file.id);
  }

  fileUrl(file: DocumentFileDto, inline = false): string {
    return this.repository.fileUrl(this.id(), file.id, inline);
  }

  day(iso: string): string {
    return formatDay(iso);
  }

  expiry(document: DocumentDto): string {
    return document.expiresOn ? expiryText(daysUntil(document.expiresOn, new Date())) : '';
  }

  transactionLink(id: string) {
    return transactionLink(id);
  }

  /** Loads the page again, and starts the wait for the text again. */
  reload(): void {
    this.stoppedPolling.set(false);
    this.waitingSince.set(null);
    this.version.update((v) => v + 1);
  }

  /** The last save was refused: the document was changed somewhere else. The form keeps what was typed. */
  readonly conflict = signal(false);
  /** The version that the form started from. */
  private basedOn: string | null = null;

  startEdit(document: DocumentDto): void {
    this.basedOn = document.updatedAt;
    this.conflict.set(false);
    this.form.set(createDetailsForm(document));
    this.editing.set(true);
  }

  cancelEdit(): void {
    this.editing.set(false);
    this.conflict.set(false);
    this.form.set(null);
  }

  /** Drops what was typed, and shows the version of the server. */
  discardMine(): void {
    this.cancelEdit();
    this.version.update((v) => v + 1);
  }

  /** Saves the details; with `replace`, also over a version that was changed somewhere else. */
  save(replace = false): void {
    const form = this.form();
    if (!form || this.busy()) return;
    form.markAllAsTouched();
    if (form.invalid) return;
    this.busy.set(true);
    const details = { ...detailsOf(form), basedOn: replace ? null : this.basedOn };
    this.repository.update(this.id(), details).subscribe({
      next: (document) => {
        this.busy.set(false);
        this.cancelEdit();
        this.dataChanges.changed();
        this.toasts.success(`Saved “${document.title}”`);
        this.version.update((v) => v + 1);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        if (isConflict(error)) this.conflict.set(true);
        else this.toasts.error(changeError(error, 'Could not save the details.'));
      },
    });
  }

  retryOcr(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.repository.retryOcr(this.id()).subscribe({
      next: () => {
        this.busy.set(false);
        this.toasts.success('The text is read again.');
        this.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.toasts.error(changeError(error, 'Could not run the OCR again.'));
      },
    });
  }

  confirmDelete(document: DocumentDto): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.repository.delete(document.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.confirmingDelete.set(false);
        this.dataChanges.changed();
        this.toasts.success(`Deleted “${document.title}”`);
        void this.router.navigateByUrl('/documents');
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.confirmingDelete.set(false);
        this.toasts.error(changeError(error, 'Could not delete the document.'));
      },
    });
  }

  link(transaction: TransactionOutputDto): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.repository.linkTransaction(this.id(), transaction.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.picking.set(false);
        this.toasts.success(`Linked to “${transaction.description}”`);
        this.version.update((v) => v + 1);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.toasts.error(changeError(error, 'Could not link the transaction.'));
      },
    });
  }

  confirmUnlink(view: LinkView): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.repository.unlink(this.id(), view.link.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.unlinking.set(null);
        this.toasts.success('Unlinked');
        this.version.update((v) => v + 1);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.unlinking.set(null);
        this.toasts.error(changeError(error, 'Could not unlink.'));
      },
    });
  }

  /** "Costco, Oct 3, 2026" or "the GIC of EQ Bank": what the unlink confirmation names. */
  linkName(view: LinkView): string {
    if (view.link.kind === MONEY_GIC_LINK) {
      return view.gic ? `the ${kindLabel(view.gic.kind)} of ${view.gic.issuer}` : 'this GIC';
    }
    const t = view.transaction;
    return t ? `“${t.description}”, ${formatDay(t.date)}` : 'this transaction';
  }

  /** "4.25% · Brokerage · matures Oct 1, 2027" (or "cashed …"): the second line of a GIC link. */
  gicText(gic: GicOutputDto): string {
    const end = gic.cashedOn
      ? `cashed ${formatDay(gic.cashedOn)}`
      : `${gic.status === GicStatus.Matured ? 'matured' : 'matures'} ${formatDay(gic.maturityDate)}`;
    return `${formatRate(gic.rate)} · ${gic.accountName} · ${end}`;
  }

  gicTitle(gic: GicOutputDto): string {
    return `${kindLabel(gic.kind)} · ${gic.issuer}`;
  }

  /** All GICs, asked once for all the GIC links of the page. */
  private gics?: Observable<GicOutputDto[]>;

  /** A transaction link with its transaction: visible, else deleted, else unknown (null). A GIC link with its GIC. */
  private viewOf(link: DocumentLinkDto) {
    if (link.kind === MONEY_GIC_LINK) {
      this.gics ??= this.gicRepository.getAll().pipe(shareReplay(1));
      const id = link.targetId.toLowerCase();
      return this.gics.pipe(
        map((all): LinkView => ({ link, gic: all.find((g) => g.id.toLowerCase() === id) ?? null })),
        catchError(() => {
          this.gics = undefined;
          return of<LinkView>({ link, gic: null });
        }),
      );
    }
    if (link.kind !== MONEY_TRANSACTION_LINK) return of<LinkView>({ link });
    return this.transactions.find(link.targetId).pipe(
      switchMap((found) => (found ? of(found) : this.transactions.find(link.targetId, true))),
      map((transaction): LinkView => ({ link, transaction })),
      catchError(() => of<LinkView>({ link, transaction: null })),
    );
  }
}
