# Codex Workstream: Tasks, Views, CRM Relationships, and Access Control

## Goal

Continue the unified CRM workspace from the current implementation. Own project/task behavior, shared data models, role enforcement, CRM relationships, and team workload. Coordinate through the API contracts below; do not edit the Gemini-owned Docs or Calendar files.

## Current state

- Projects, lists, tasks, epics, and subtasks are stored as embedded MongoDB documents.
- Project pages currently have List, Kanban, Table, and a basic monthly Gantt view.
- Tasks support title, status, priority, dates, assignee, and epic progress roll-up.
- Won deals can create a starter project and kickoff doc.
- Accounts, search, and a basic team workload page exist.
- The project/task UI and API do not yet provide full detail drawers, comments, dependencies, saved views, or scoped access.

## Work items

### 1. Finish task execution and hierarchy

- Add a task detail drawer that preserves the current project/list view context.
- Support editing description, type, dates, priority, assignee, estimated/actual hours, progress, and parent task.
- Render the Epic > Task > Subtask hierarchy as collapsible rows in List view.
- Add comments and task activity history. Record status, date, assignee, and parent changes with actor and timestamp.
- Add finish-to-start dependencies. Validate that referenced tasks exist and reject cycles server-side.
- Improve Gantt: day/week/month zoom, dependency arrows, due-only milestones, epic date rollups, and soft conflict warnings.
- Validate `dueDate >= startDate`; keep drag and inline edits optimistic with rollback and a visible error message.
- Preserve the current project-level API shape where practical. Add a task identifier to API responses where the UI needs to call an existing route.

### 2. Saved views and table actions

- Persist active view, filters, sort, grouping, and visible columns by user and scope.
- Support sortable columns, column visibility, and CSV/JSON export in Table view.
- Keep view state isolated per user and list/project scope; do not store personal view state on the shared project record.

### 3. CRM relationships and handoff

- Replace company-name-only matching with explicit Account relationships for Contacts and Deals while retaining compatibility with existing records.
- Keep INR formatting with `en-IN` grouping and expected close dates.
- Ensure Won deal conversion is idempotent and retains the Account/Deal links on the resulting Project.
- Add a clear route from the Deal to its converted Project.

### 4. Roles and server-side access

- Define role behavior for Admin (currently named `Super Admin`), Manager, Member, and Sales Rep.
- Preserve existing accounts and sessions during any role-name migration.
- Enforce access in every relevant API: Sales Reps can manage owned CRM records and follow-ups, and cannot mutate internal project work; Members/Managers can access their allowed projects; Admins retain full access.
- Apply the same permissions to search, calendar data, docs, workload, and mutation routes. Coordinate any changes to Gemini-owned endpoints by sending the required auth contract instead of editing their files.
- Do not rely on hidden navigation or client-side checks for access control.

### 5. Team capacity

- Connect task assignee and estimated hours to the workload page.
- Show open, overdue, due-this-week, estimated-hours, and active owned pipeline summaries.
- Restrict member and pipeline data according to the role rules above.

## File ownership

Codex owns the shared project, CRM, auth, and team implementation, including:

- `src/lib/models.ts`, `src/lib/schemas.ts`, `src/lib/auth.ts`
- `src/app/api/projects/**`, `src/app/api/leads/**`, `src/app/api/contacts/**`, `src/app/api/accounts/**`, `src/app/api/users/**`, `src/app/api/team/**`, `src/app/api/workload/**`, `src/app/api/search/**`
- `src/app/projects/**`, `src/app/team/**`, `src/components/projects-workspace.tsx`, `src/components/team-workspace.tsx`
- CRM navigation and UI in `src/components/crm.tsx`
- New project/task/view configuration models and routes as needed

Do not edit these Gemini-owned files while the parallel workstream is active:

- `src/lib/docs-model.ts`, `src/lib/events-model.ts`
- `src/app/api/docs/**`, `src/app/api/calendar/**`
- `src/app/docs/**`, `src/app/calendar/**`
- `src/components/docs-workspace.tsx`, `src/components/calendar-workspace.tsx`

Shared `src/components/workspace-shell.tsx` should only be changed by agreement if a navigation or global-search change is required.

## Acceptance criteria

- Task hierarchy, details, comments, activity, and dependencies work after reload and are authorized on the server.
- Circular dependencies and invalid date ranges are rejected by the API.
- Gantt dependencies and milestones represent persisted task data.
- User view settings do not leak between users or scopes.
- CRM records use explicit Account links while old company-name data remains usable.
- Role checks cover reads and writes, including search and aggregate endpoints.
- Workload counts and hours reflect the tasks assigned through the UI.

## Coordination contract with Gemini

- Gemini may call existing project task endpoints for Docs-to-Task conversion and Calendar rescheduling.
- If a new project/task endpoint is needed, Codex will own and expose it; Gemini should describe the required request/response shape in its handoff rather than editing project routes.
- Codex will apply consistent `requireUser`/role policy to Docs and Calendar endpoints after Gemini reports its changes. Do not make parallel edits to those route files.

