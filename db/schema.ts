import { boolean, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  url: text("url").notNull().unique(),
  stack: text("stack"),
  status: integer("status").notNull().default(0),
  isOnline: boolean("is_online").notNull().default(false),
  responseTime: integer("response_time").notNull().default(0),
  healthScore: integer("health_score").notNull().default(0),
  lastChecked: timestamp("last_checked", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditIssues = pgTable("audit_issues", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  category: text("category").notNull(),
  severity: text("severity", { enum: ["high", "medium", "low"] }).notNull(),
  title: text("title").notNull(),
  solution: text("solution").notNull(),
  ruleKey: text("rule_key").notNull().default("legacy"),
  evidence: text("evidence").notNull().default(""),
  status: text("status", { enum: ["open", "ignored"] }).notNull().default("open"),
  ignoreReason: text("ignore_reason"),
});

export const deployLogs = pgTable("deploy_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  note: text("note").notNull(),
  type: text("type", { enum: ["deploy", "bug", "todo"] }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ProjectRow = typeof projects.$inferSelect;
export type AuditIssueRow = typeof auditIssues.$inferSelect;
export type DeployLogRow = typeof deployLogs.$inferSelect;
