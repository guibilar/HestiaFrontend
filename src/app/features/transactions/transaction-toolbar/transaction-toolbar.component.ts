import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, filter, merge } from 'rxjs';
import { Flow } from '../../../core/models/enums/flow';
import { TransactionFilterInputDto } from '../../../core/models/inputs/transaction-filter-input-dto';
import { AccountOutputDto } from '../../../core/models/outputs/account-output-dto';
import { CategoryReference } from '../../../core/models/outputs/category-output-dto';
import { TagReference } from '../../../core/models/outputs/tag-output-dto';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { FLOW_LABELS } from '../../../shared/utils/flow-helper';
import {
  DATE_PRESETS,
  DatePresetId,
  describeRange,
  matchDatePreset,
  yearStillTyped,
} from '../../../shared/utils/date-presets';
import { sameCriteria } from '../transaction-list/transaction-list-query';

/** The criteria this toolbar controls; paging and sorting stay with the page. */
export type TransactionCriteria = Pick<
  TransactionFilterInputDto,
  'description' | 'categoryId' | 'tagId' | 'accountId' | 'flow' | 'startDate' | 'endDate'
>;

type CriteriaKey = keyof TransactionCriteria;

/** What the period picker offers: every preset, all dates, or dates of one's own. */
export type PeriodChoice = DatePresetId | 'all' | 'custom';

interface Chip {
  /** "dates" stands for both dates, when they are a preset. */
  key: CriteriaKey | 'dates';
  label: string;
}

export const SEARCH_DEBOUNCE_MS = 300;

/**
 * Search, category, tag, account, flow and date filters that apply as you type, with removable chips for active
 * filters. Dates are picked from presets ("Last 3 months"), or typed in for a custom range.
 */
@Component({
  selector: 'app-transaction-toolbar',
  imports: [ReactiveFormsModule, IconComponent],
  templateUrl: './transaction-toolbar.component.html',
  styles: `
    .search {
      flex: 1 1 9rem;
      min-width: 9rem;
    }

    .filters {
      display: contents;
    }

    @media (max-width: 767.98px) {
      .filters {
        display: none;
        width: 100%;
        flex-wrap: wrap;
        gap: 0.5rem;
      }

      .filters.open {
        display: flex;
      }
    }

    @media (min-width: 768px) {
      .search {
        min-width: 14rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransactionToolbarComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly filter = input.required<TransactionFilterInputDto>();
  /** For the account filter; the page loads them. */
  readonly accounts = input<AccountOutputDto[]>([]);
  /** For the category filter; the page loads them. */
  readonly categories = input<CategoryReference[]>([]);
  /** For the tag filter, shown once there are tags; the page loads them. */
  readonly tags = input<TagReference[]>([]);
  readonly criteriaChange = output<TransactionCriteria>();

  readonly flows = Object.values(Flow);
  readonly flowLabels = FLOW_LABELS;
  readonly datePresets = DATE_PRESETS;

  /** Phones: the filters are open below the search. Wide screens always show them. */
  readonly filtersOpen = signal(false);

  /** Shows the From and To fields: chosen as "Custom range", or dates that aren't a preset. */
  readonly customRange = signal(false);
  /** The custom range ends before it starts; it isn't applied until it doesn't. */
  readonly rangeBackwards = signal(false);

  readonly form = this.fb.group({
    description: '',
    categoryId: this.fb.control<string | null>(null),
    tagId: this.fb.control<string | null>(null),
    accountId: this.fb.control<string | null>(null),
    flow: this.fb.control<Flow | null>(null),
    period: this.fb.control<PeriodChoice>('all'),
    startDate: '',
    endDate: '',
  });

  readonly chips = computed<Chip[]>(() => {
    const filter = this.filter();
    const chips: Chip[] = [];
    if (filter.description) chips.push({ key: 'description', label: `“${filter.description}”` });
    if (filter.categoryId) {
      const category = this.categories().find((c) => c.id === filter.categoryId);
      chips.push({ key: 'categoryId', label: category?.name ?? 'Category' });
    }
    if (filter.tagId) {
      const tag = this.tags().find((t) => t.id === filter.tagId);
      chips.push({ key: 'tagId', label: `#${tag?.name ?? 'Tag'}` });
    }
    if (filter.accountId) {
      const account = this.accounts().find((a) => a.id === filter.accountId);
      chips.push({ key: 'accountId', label: account?.name ?? 'Account' });
    }
    if (filter.flow) chips.push({ key: 'flow', label: FLOW_LABELS[filter.flow] });
    const period = matchDatePreset(filter, new Date());
    const preset = DATE_PRESETS.find((p) => p.id === period);
    if (preset) {
      chips.push({ key: 'dates', label: `${preset.label} · ${describeRange(filter)}` });
    } else if (filter.startDate && filter.startDate === filter.endDate) {
      // One day (T65), for example from a link to one transaction: one chip.
      chips.push({ key: 'dates', label: describeRange(filter) });
    } else {
      if (filter.startDate) chips.push({ key: 'startDate', label: `From ${filter.startDate}` });
      if (filter.endDate) chips.push({ key: 'endDate', label: `To ${filter.endDate}` });
    }
    return chips;
  });

  /** The search the fields were last synced to, to tell a search being typed from one applied. */
  private syncedDescription: string | undefined;

  constructor() {
    // Keep the fields in sync with the applied filter (e.g. after a chip is removed)...
    effect(() => {
      const filter = this.filter();
      const period = matchDatePreset(filter, new Date());
      if (period === 'custom') this.customRange.set(true);
      // The fields now hold the applied range, which is never backwards: an earlier warning is about dates gone.
      this.rangeBackwards.set(false);
      // ...but not a search still being typed, when the search applied stays the same: it applies once typing pauses.
      const typed = this.form.controls.description.value;
      const typing =
        filter.description === this.syncedDescription &&
        (typed.trim() || undefined) !== filter.description;
      this.syncedDescription = filter.description;
      this.form.setValue(
        {
          description: typing ? typed : (filter.description ?? ''),
          categoryId: filter.categoryId ?? null,
          tagId: filter.tagId ?? null,
          accountId: filter.accountId ?? null,
          flow: filter.flow ?? null,
          period,
          startDate: filter.startDate ?? '',
          endDate: filter.endDate ?? '',
        },
        { emitEvent: false },
      );
    });

    const controls = this.form.controls;
    merge(
      controls.description.valueChanges.pipe(
        debounceTime(SEARCH_DEBOUNCE_MS),
        // Compare with the applied search, not the last typed one: after a chip or "Clear all"
        // resets the field, typing the same words again must search again.
        filter((value) => (value.trim() || undefined) !== this.filter().description),
      ),
      controls.categoryId.valueChanges,
      controls.tagId.valueChanges,
      controls.accountId.valueChanges,
      controls.flow.valueChanges,
      controls.startDate.valueChanges,
      controls.endDate.valueChanges,
    )
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => {
        const criteria = this.criteria();
        // Halfway through typing a year: nothing to apply or warn about yet.
        if (yearStillTyped(criteria.startDate) || yearStillTyped(criteria.endDate)) return;
        // Typed the wrong way round: say so, and keep the list as it is until the range makes sense.
        const backwards =
          !!criteria.startDate && !!criteria.endDate && criteria.startDate > criteria.endDate;
        this.rangeBackwards.set(backwards);
        // A search that was typed and then reset (by "Clear all") leaves nothing new to apply.
        if (!backwards && !sameCriteria(criteria, this.filter()))
          this.criteriaChange.emit(criteria);
      });

    controls.period.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((period) => this.choosePeriod(period));
  }

  private choosePeriod(period: PeriodChoice): void {
    // Custom keeps the dates there are, for the fields to change.
    this.customRange.set(period === 'custom');
    if (period === 'custom') return;
    const range = DATE_PRESETS.find((p) => p.id === period)?.range(new Date()) ?? {};
    this.criteriaChange.emit({
      ...this.criteria(),
      startDate: range.startDate,
      endDate: range.endDate,
    });
  }

  /** Removes one applied criterion; a search still being typed isn't applied with it, but stays in its field. */
  remove(key: Chip['key']): void {
    const applied = this.appliedCriteria();
    const next =
      key === 'dates'
        ? { ...applied, startDate: undefined, endDate: undefined }
        : { ...applied, [key]: undefined };
    // No dates left: the period reads "All dates", so the empty custom fields go too.
    if (!next.startDate && !next.endDate) this.customRange.set(false);
    this.criteriaChange.emit(next);
  }

  clearAll(): void {
    this.form.controls.description.setValue('', { emitEvent: false });
    this.customRange.set(false);
    this.criteriaChange.emit({});
  }

  private appliedCriteria(): TransactionCriteria {
    const { description, categoryId, tagId, accountId, flow, startDate, endDate } = this.filter();
    return { description, categoryId, tagId, accountId, flow, startDate, endDate };
  }

  private criteria(): TransactionCriteria {
    const value = this.form.getRawValue();
    return {
      description: value.description.trim() || undefined,
      categoryId: value.categoryId ?? undefined,
      tagId: value.tagId ?? undefined,
      accountId: value.accountId ?? undefined,
      flow: value.flow ?? undefined,
      startDate: value.startDate || undefined,
      endDate: value.endDate || undefined,
    };
  }
}
