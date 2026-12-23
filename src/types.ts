export type SpouseRole = 'husband' | 'wife' | 'son' | 'daughter';
export type FamilyRole = SpouseRole;

export type GroceryCategory =
  | 'بقالة ومواد غذائية'
  | 'خضار وفواكه'
  | 'لحوم ودواجن'
  | 'منظفات ومستلزمات'
  | 'مخبوزات وحلويات'
  | 'صيدلية وعناية'
  | string;

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: SpouseRole;
  avatar?: string;
}

export interface HouseholdMember {
  id: string;
  name: string;
  email?: string;
  password?: string;
  role: SpouseRole;
  joinedAt: string;
  lastActive: string;
  status?: 'active' | 'suspended';
  avatar?: string;
}

export interface AdminUserView {
  id: string;
  name: string;
  email: string;
  role: SpouseRole;
  status: 'active' | 'suspended';
  joinedAt: string;
  lastActive: string;
  householdCode: string;
  householdTitle: string;
  requestsCount: number;
}

export interface AdminHouseholdView {
  inviteCode: string;
  title: string;
  createdAt: string;
  currency: string;
  membersCount: number;
  requestsCount: number;
  pendingCount: number;
  purchasedCount: number;
}

export interface AdminStats {
  totalHouseholds: number;
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  totalRequests: number;
  pendingRequests: number;
  purchasedRequests: number;
  totalSpent?: number;
}

export interface GroceryRequest {
  id: string;
  title: string;
  quantity?: string;
  category: string;
  urgency: 'normal' | 'urgent';
  notes?: string;
  addedBy: {
    id: string;
    name: string;
    role: SpouseRole;
  };
  createdAt: string;
  status: 'pending' | 'purchased';
  purchasedBy?: {
    id: string;
    name: string;
    role: SpouseRole;
  };
  purchasedAt?: string;
  price?: number;
  currency?: string;
}

export interface PushSubscriptionItem {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userId: string;
  role: SpouseRole;
  updatedAt: string;
  deviceName?: string;
}

export interface FixedExpenseItem {
  id: string;
  title: string;
  amount: number;
  category?: string;
  dueDate?: string;
  isPaid?: boolean;
  paidCycleKey?: string;
  notes?: string;
  updatedAt?: string;
}

export type SavingsGoalType = 'savings' | 'investment';
export type SavingsDeductionMode = 'fixed' | 'variable';

export interface SavingsContribution {
  id: string;
  amount: number;
  date: string;
  monthLabel: string;
  note?: string;
  addedByName?: string;
}

export interface SavingsGoal {
  id: string;
  title: string;
  type: SavingsGoalType;
  category: string;
  targetAmount: number;
  initialAmount: number;
  deductionMode: SavingsDeductionMode;
  monthlyAmount?: number;
  durationMonths: number;
  startDate: string;
  targetDate: string;
  expectedAnnualReturn?: number;
  notes?: string;
  contributions: SavingsContribution[];
  createdAt: string;
  updatedAt: string;
}

export interface HouseholdData {
  inviteCode: string;
  title?: string;
  createdAt: string;
    trialStartedAt?: string;
  subscriptionStatus?: 'trial' | 'active';
  currency: string;
  language?: 'ar' | 'en' | 'fr' | 'tr';
  monthlySalary?: number;
  salaryCycleStartDay?: number;
  shareSalaryWithHousehold?: boolean;
  fixedExpenses?: FixedExpenseItem[];
  fixedExpensesCycleKey?: string;
  shareSavingsWithWife?: boolean;
  savingsGoals?: SavingsGoal[];
  members: HouseholdMember[];
  requests: GroceryRequest[];
  pushSubscriptions?: PushSubscriptionItem[];
}

export type RealtimeEvent =
  | {
      type: 'INIT';
      payload: HouseholdData;
    }
  | {
      type: 'ITEM_ADDED';
      payload: {
        request: GroceryRequest;
        actor: { id: string; name: string; role: SpouseRole };
      };
    }
  | {
      type: 'ITEM_PURCHASED';
      payload: {
        request: GroceryRequest;
        actor: { id: string; name: string; role: SpouseRole };
      };
    }
  | {
      type: 'ITEM_DELETED';
      payload: {
        requestId: string;
        actor: { id: string; name: string; role: SpouseRole };
      };
    }
  | {
      type: 'MEMBER_JOINED';
      payload: {
        member: HouseholdMember;
      };
    };
