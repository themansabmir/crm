# Gemini Workstream: Docs and Calendar

## Goal

Build out the Docs and Calendar modules in parallel with the Codex project/RBAC work. Keep changes inside the files listed under ownership. Use the current authenticated APIs and avoid edits to project/task models, routes, shared navigation, and CRM components.

## Current state

- Docs has a global Markdown textarea editor, search, create/edit/delete, and snapshots stored on content changes.
- Documents can be filtered/created for a project using `projectId` in the URL.
- Calendar has Month/Week/Day layouts with project task dates, CRM follow-ups, expected deal close dates, and team meetings.
- Meetings can be added, but there is no calendar drag-rescheduling or quick-add flow for tasks/follow-ups.

## Work items

### 1. Docs editor and history

- Improve the editor with a formatting toolbar and Markdown preview; support headings, emphasis, lists, checklists, code blocks, quotes, tables, and links.
- Add project/list/task placement controls and show document location in the docs list.
- Add a usable version history panel: list saved snapshots, show author/time, preview a snapshot, and restore it with confirmation.
- Add auto-save with a visible saved/saving/error state while retaining manual Save.
- Add highlight-to-task for selected text or a checklist line. Use the existing task API; request an API change from Codex if the current contract is insufficient.
- Keep rendering safe: treat Markdown as text or sanitize rendered HTML before displaying it.

### 2. Calendar interactions

- Add quick-create flows for a project task, CRM follow-up, and team meeting from a selected date.
- Add drag-to-reschedule for calendar events. Persist through existing project and lead APIs; add the request identifiers needed to event records in the Calendar API response.
- Add date and source filters for assignee, project, deal, and module where the current data supports them.
- Keep task, follow-up, deal-close, and meeting layers independently toggleable.
- Show multi-day task spans when start and due dates are both present; preserve due-only milestone behavior where possible.
- Provide clear success/error feedback and refresh calendar data after changes.

## File ownership

Gemini owns only these files while parallel work is active:

- `src/lib/docs-model.ts`, `src/lib/events-model.ts`
- `src/app/api/docs/**`, `src/app/api/calendar/**`
- `src/app/docs/**`, `src/app/calendar/**`
- `src/components/docs-workspace.tsx`, `src/components/calendar-workspace.tsx`

Do not edit:

- `src/lib/models.ts`, `src/lib/schemas.ts`, or `src/lib/auth.ts`
- `src/app/api/projects/**`, `src/app/api/leads/**`, `src/app/api/contacts/**`, `src/app/api/accounts/**`, `src/app/api/users/**`, `src/app/api/search/**`, `src/app/api/workload/**`
- `src/app/projects/**`, `src/app/team/**`
- `src/components/projects-workspace.tsx`, `src/components/crm.tsx`, `src/components/team-workspace.tsx`, `src/components/workspace-shell.tsx`

If Docs or Calendar access rules need changes, report the endpoint and required policy to Codex; do not make a conflicting auth edit. If a new project-task API is required, report the contract needed and let Codex implement it.

## Acceptance criteria

- Docs support practical formatting, preview, autosave state, project placement, and browsable/restorable snapshots.
- A selection can be converted into a task without losing its source document link.
- Calendar quick-create works for meetings, follow-ups, and project tasks from the selected date.
- Dragging a supported event persists its new date; errors restore the old date and show feedback.
- Filters and layer toggles combine correctly, and task spans render across their start-to-due range.
- No unsanitized HTML from Markdown is rendered.

## Handoff notes

- Summarize changed files and any API contracts required from Codex.
- Do not modify files outside the ownership list, even if a shared model or project route seems convenient; request the needed change instead.

