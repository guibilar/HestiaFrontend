import { CategoryReference } from './category-output-dto';
import { TransactionType } from '../enums/transaction-type';
import { AccountType } from '../enums/account-type';
import { Flow } from '../enums/flow';
import { BudgetOutputDto } from './budget-output-dto';
import { TagReference } from './tag-output-dto';

export interface TransactionOutputDto {
  id: string;
  date: string;
  amount: number;
  description: string;
  category: CategoryReference;
  /** Picked by hand: re-applying the category rules leaves it alone. */
  categoryLocked: boolean;
  /** Deleted: kept only so re-importing its statement doesn't add it back. */
  hidden?: boolean;
  transactionType?: TransactionType;
  accountId: string;
  accountName: string;
  accountType: AccountType;
  /** What it counts as in the reports. */
  flow: Flow;
  /** Picked by hand: re-applying the flow rules leaves it alone. */
  flowLocked: boolean;
  /** A transfer whose other side is not in Hestia, and that is right: the unmatched transfers leave it out. */
  transferChecked?: boolean;
  budgetId: string;
  budget?: BudgetOutputDto | null;
  /** A note of one's own, up to 500 characters. */
  note?: string | null;
  /** By name. */
  tags?: TagReference[];
  /** The GIC that the row is about: Money added it to the cash account of the GIC. */
  gicId?: string | null;
}
