import { ChangeDetectionStrategy, Component, OnInit, inject, input, output } from '@angular/core';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { CADENCE_LABELS } from '../../shared/utils/insights';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SubscriptionDto } from '../../core/models/outputs/subscription-output-dto';
import {
  SUBSCRIPTION_LIMITS,
  SubscriptionInputDto,
} from '../../core/models/inputs/subscription-input-dto';

/** The reminders to pick from, in days before the charge ('' for none). */
export const REMINDER_CHOICES: readonly { value: string; label: string }[] = [
  { value: '', label: 'No reminder' },
  { value: '0', label: 'On the day' },
  { value: '1', label: '1 day before' },
  { value: '3', label: '3 days before' },
  { value: '7', label: '1 week before' },
  { value: '14', label: '2 weeks before' },
  { value: '30', label: '30 days before' },
];

/** Tracks a recurring payment, or changes a tracked one: its name, a reminder before each charge, and notes. */
@Component({
  selector: 'app-subscription-form',
  imports: [MoneyPipe, ReactiveFormsModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="onSubmit()">
      <p class="small text-body-secondary">
        {{ subscription().merchant }} · {{ subscription().variableAmount ? '~' : ''
        }}{{ subscription().amount | money }} {{ cadenceLabels[subscription().cadence] }}
      </p>
      <div class="mb-3">
        <label for="subscription-name" class="form-label">Name</label>
        <input
          type="text"
          id="subscription-name"
          class="form-control"
          formControlName="name"
          autocomplete="off"
          [placeholder]="subscription().merchant"
          [maxlength]="limits.name"
        />
      </div>
      <div class="mb-3">
        <label for="subscription-reminder" class="form-label">Reminder</label>
        <select id="subscription-reminder" class="form-select" formControlName="reminder">
          @for (choice of choices; track choice.value) {
            <option [value]="choice.value">{{ choice.label }}</option>
          }
        </select>
        <div class="form-text">An alert on Today, and on your phone with push on.</div>
      </div>
      <div class="mb-3">
        <label for="subscription-notes" class="form-label">Notes</label>
        <textarea
          id="subscription-notes"
          class="form-control"
          rows="3"
          formControlName="notes"
          placeholder="How to cancel it, the plan, who uses it"
          [maxlength]="limits.notes"
        ></textarea>
      </div>
      <div class="d-flex justify-content-end gap-2">
        <button type="button" class="btn btn-outline-secondary" (click)="cancelled.emit()">
          Cancel
        </button>
        <button type="submit" class="btn btn-primary" [disabled]="saving()">
          {{ subscription().decision === 'Tracked' ? 'Save' : 'Track' }}
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubscriptionFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly subscription = input.required<SubscriptionDto>();
  readonly saving = input(false);
  readonly submitSubscription = output<SubscriptionInputDto>();
  readonly cancelled = output<void>();

  readonly limits = SUBSCRIPTION_LIMITS;
  readonly cadenceLabels = CADENCE_LABELS;
  choices = REMINDER_CHOICES;

  readonly form = this.fb.group({
    name: ['', Validators.maxLength(SUBSCRIPTION_LIMITS.name)],
    reminder: [''],
    notes: ['', Validators.maxLength(SUBSCRIPTION_LIMITS.notes)],
  });

  ngOnInit(): void {
    const subscription = this.subscription();
    const days = subscription.remindDaysBefore;
    const reminder = days === null ? '' : String(days);
    // A reminder set on another device can be a day count that is not in the list.
    if (!this.choices.some((choice) => choice.value === reminder)) {
      this.choices = [...REMINDER_CHOICES, { value: reminder, label: `${days} days before` }];
    }
    this.form.setValue({
      name: subscription.name === subscription.merchant ? '' : subscription.name,
      reminder,
      notes: subscription.notes ?? '',
    });
  }

  onSubmit(): void {
    if (this.form.invalid) return;
    const { name, reminder, notes } = this.form.getRawValue();
    this.submitSubscription.emit({
      decision: 'Tracked',
      name: name.trim() || null,
      remindDaysBefore: reminder === '' ? null : Number(reminder),
      notes: notes.trim() || null,
    });
  }
}
