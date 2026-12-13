import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RegisteredPlan } from '../../core/models/enums/registered-plan';
import { GicInsuranceReport } from '../../core/models/outputs/gic-output-dto';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { IconComponent } from '../../shared/ui/icon/icon.component';

/** Where a group of GICs is: "outside a plan", "in a TFSA". */
const WHERE: Record<RegisteredPlan, string> = {
  [RegisteredPlan.None]: 'outside a plan',
  [RegisteredPlan.Tfsa]: 'in a TFSA',
  [RegisteredPlan.Rrsp]: 'in an RRSP',
  [RegisteredPlan.Fhsa]: 'in an FHSA',
};

/**
 * A warning for each issuer and plan whose GICs pay more at maturity than the CDIC limit. Nothing shows when all
 * groups are within it.
 */
@Component({
  selector: 'app-gic-insurance',
  imports: [MoneyPipe, IconComponent],
  template: `
    @if (over().length > 0) {
      <div class="alert alert-warning d-flex gap-2 mb-3" role="status">
        <app-icon name="alert-circle" [size]="18" class="flex-shrink-0 mt-1" />
        <div class="min-w-0">
          <div class="fw-semibold mb-1">Above the CDIC limit</div>
          <ul class="list-unstyled mb-1" aria-label="Over the CDIC limit">
            @for (group of over(); track group.issuer + group.plan) {
              <li>
                {{ group.issuer }} {{ where[group.plan] }}: {{ group.maturityValue | money }} at
                maturity, {{ group.overLimit | money }} above the limit
              </li>
            }
          </ul>
          <p class="small mb-0">
            The CDIC insures {{ report().limit | money }} for each person, at each member
            institution, in each category (a TFSA, an RRSP, an FHSA, and deposits outside a plan are
            separate). Other deposits at the same bank count too. A credit union has provincial
            insurance with other rules.
          </p>
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GicInsuranceComponent {
  readonly report = input.required<GicInsuranceReport>();

  readonly over = computed(() => this.report().groups.filter((group) => group.overLimit > 0));
  protected readonly where = WHERE;
}
