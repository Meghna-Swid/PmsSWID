import {
  pgEnum,
  pgTable,
  text,
  uuid,
  timestamp,
  integer,
  boolean,
  jsonb,
} from 'drizzle-orm/pg-core';

export const appRole = pgEnum('app_role', [
  'employee',
  'manager',
  'coordinator',
  'director',
  'md',
]);

export const reviewStatus = pgEnum('review_status', ['draft', 'submitted']);

export const employeeStatus = pgEnum('employee_status', ['active', 'inactive']);

export const authUsers = pgTable(
  'users',
  {
    id: uuid('id').primaryKey(),
  },
  { schema: 'auth' },
);

export const departments = pgTable('departments', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
});

export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey().references(() => authUsers.id, { onDelete: 'cascade' }),
  employeeId: text('employee_id').notNull().unique(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  departmentId: uuid('department_id').references(() => departments.id, { onDelete: 'set null' }),
  designation: text('designation').nullable(),
  reportingManagerId: uuid('reporting_manager_id').references(() => profiles.id, { onDelete: 'set null' }),
  status: employeeStatus('status').notNull().default('active'),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
});

export const userRoles = pgTable('user_roles', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => authUsers.id, { onDelete: 'cascade' }),
  role: appRole('role').notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
});

export const reviewQuestions = pgTable('review_questions', {
  id: uuid('id').primaryKey().defaultRandom(),
  questionText: text('question_text').notNull(),
  orderIndex: integer('order_index').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
});

export const reviews = pgTable('reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  revieweeId: uuid('reviewee_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  reviewerId: uuid('reviewer_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  reviewerRole: appRole('reviewer_role').notNull(),
  periodMonth: integer('period_month').notNull(),
  periodYear: integer('period_year').notNull(),
  status: reviewStatus('status').notNull().default('draft'),
  comments: text('comments').nullable(),
  submittedAt: timestamp('submitted_at', { mode: 'date' }).nullable(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).notNull().defaultNow(),
});

export const reviewAnswers = pgTable('review_answers', {
  id: uuid('id').primaryKey().defaultRandom(),
  reviewId: uuid('review_id').notNull().references(() => reviews.id, { onDelete: 'cascade' }),
  questionId: uuid('question_id').notNull().references(() => reviewQuestions.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
});

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorId: uuid('actor_id').references(() => authUsers.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  targetTable: text('target_table').nullable(),
  targetId: uuid('target_id').nullable(),
  metadata: jsonb('metadata').nullable(),
  createdAt: timestamp('created_at', { mode: 'date' }).notNull().defaultNow(),
});
