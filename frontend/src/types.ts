export type UserRole =
  | 'CITIZEN'
  | 'ADMIN'
  | 'MUNICIPAL_AUTHORITY'
  | 'FIELD_WORKER'
  | 'VERIFICATION_OFFICER';

export type PriorityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type ComplaintStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'AWAITING_VERIFICATION'
  | 'RESOLVED'
  | 'REJECTED'
  | 'RETURNED_FOR_REWORK'
  | 'MERGED'
  | 'ESCALATED';

export interface Department {
  _id: string;
  name: string;
  code: string;
  description?: string;
  contactEmail?: string;
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  defaultDepartmentId?: Department | string | null;
  defaultPriority: PriorityLevel;
  slaHours: number;
  iconName: string;
  isActive: boolean;
  count?: number;
}

export interface User {
  id: string;
  _id?: string;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
  departmentId?: Department | string | null;
  isActive: boolean;
  isAvailableWorker?: boolean;
}

export interface ComplaintImage {
  _id: string;
  complaintId: string;
  imageType: 'ORIGINAL' | 'PROGRESS' | 'AFTER_REPAIR';
  filePath: string;
  originalFilename: string;
  createdAt: string;
}

export interface ComplaintUpdate {
  _id: string;
  previousStatus: string | null;
  newStatus: string;
  comment: string;
  createdAt: string;
  updatedBy?: { fullName: string; role: UserRole };
}

export interface Complaint {
  _id: string;
  complaintCode: string;
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  address?: string;
  publicAreaLabel: string;
  reportedSeverity: PriorityLevel;
  aiPredictedCategory?: string;
  aiConfidence?: number;
  aiSummary?: string;
  priority: PriorityLevel;
  priorityOverridden?: boolean;
  status: ComplaintStatus;
  categoryId?: Category;
  assignedDepartmentId?: Department | null;
  assignedWorkerId?: User | null;
  citizenId?: User | string;
  rejectionReason?: string;
  resolutionDeadline?: string;
  isOverdue: boolean;
  escalationLevel: number;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
  images?: ComplaintImage[];
  updates?: ComplaintUpdate[];
  potentialDuplicates?: any[];
  aiComparison?: any;
}

export interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  type: 'STATUS' | 'ASSIGNMENT' | 'ESCALATION' | 'VERIFICATION' | 'SYSTEM';
  isRead: boolean;
  complaintId?: string | null;
  createdAt: string;
}
