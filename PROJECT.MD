Build ElqoraLabs – Internal Sales CRM
Build a complete, functional, lightweight internal Sales CRM using Next.js and MongoDB.
The purpose of this application is to manage business contacts, sales opportunities, lead progress, team activities and follow-ups.
This is an internal CRM, not a public SaaS product. Prioritise simplicity, usability, clean architecture and maintainability.
Do not overengineer the application.
1. Technology Stack
Use:
Next.js (latest stable version, App Router)
TypeScript
Tailwind CSS
shadcn/ui
MongoDB Atlas
Mongoose
Auth.js or an equivalent secure credentials-based authentication implementation
Zod for validation
React Hook Form
Lucide icons
Use Server Components wherever possible.
Use Client Components only when necessary.
Follow reusable component and clean architecture practices.
2. Authentication & User Roles
There are exactly two roles:
Super Admin
Super Admin has complete access to the application.
Permissions:
Access the dashboard.
View, create, edit and delete contacts.
View, create, edit and delete leads.
Add activities and internal notes.
Update lead progress.
Manage next actions.
Assign leads to team members.
Access User Management.
Create new team members.
Edit team member details.
Activate and deactivate team members.
Member
Permissions:
Access the dashboard.
View all contacts.
Create and edit contacts.
View all leads.
Edit existing leads.
Update lead pipeline stages.
Add activities and internal notes.
Update next actions.
View lead activity timelines.
Restrictions:
Cannot create new leads.
Cannot delete leads.
Cannot access User Management.
Cannot create, promote or manage other users.
IMPORTANT:
Enforce permissions on the server side for every protected operation.
Hiding buttons in the frontend is not sufficient.
A Member must not be able to bypass restrictions through direct API requests or Server Actions.
Default Super Admin
Create the initial Super Admin through a database seed/bootstrap mechanism.
Initial credentials:
Email: [mansabmirsde@gmail.com](mailto:mansabmirsde@gmail.com)
Initial password: [crm@elqoralabs.com](mailto:crm@elqoralabs.com)
Security requirements:
Store initial credentials in environment variables.
Never hardcode passwords in source code.
Hash passwords using bcrypt or Argon2.
Never store plaintext passwords.
Create the admin only if it does not already exist.
Require a password change on first login.
Never expose password hashes through API responses.
Deactivated accounts must not be able to authenticate.
Provide a .env.example file.
3. Application Layout
Create a modern, minimal, light-themed dashboard interface.
Use a collapsible sidebar.
Navigation:
Dashboard
Leads
Contacts
User Management (Super Admin only)
Settings
Logout
Do not create a separate Tasks or Project Management module.
The application should be responsive, with desktop usability as the priority.
Design inspiration: modern lightweight SaaS dashboards.
Avoid:
Excessive gradients.
Unnecessary animations.
Oversized dashboard cards.
Cluttered layouts.
Unnecessary visual decoration.
Use consistent spacing, typography, neutral colours and subtle borders.
4. Dashboard
The dashboard should provide an overview of the sales pipeline.
Display these metrics:
Total Leads
Total Contacts
Active Opportunities
Won Leads
Lost Leads
Overdue Actions
Actions Due Today
Leads Without Next Action
Below the metrics, include:
Upcoming Actions
Show leads with next actions scheduled over the next seven days.
Display:
Lead name
Company
Next action
Assigned member
Due date
Priority
Overdue Actions
Display all leads whose next-action due dates have passed and whose actions are still pending.
Recent Activities
Show the latest activities across all leads.
Display:
Lead
Activity type
Description
User who performed the activity
Date and time
Recently Updated Leads
Show recently modified leads.
All dashboard metrics must be calculated from actual database records.
Allow filtering by team member where appropriate.
Dashboard cards and list items should link to their relevant records.
5. Contact Management
A Contact represents an individual person.
IMPORTANT BUSINESS RULE:
One contact can have multiple leads because the same person may approach the company for different projects or services.
Example:
Tapas Majumdar may have:
Lead 1: Education Consultancy Website
Lead 2: Student Admission Lead Generation
Both leads should be associated with the same contact.
Contact fields:
Full Name
Company / Business Name
Designation
Email
Phone Number
LinkedIn URL
Website
Location
Lead Source
General Notes
Created At
Updated At
Features:
Create contacts.
Edit contacts.
Delete contacts with appropriate safeguards.
View contact details.
Search contacts.
Filter contacts.
View all leads associated with a contact.
Display the number of associated leads.
Prevent accidental duplicates where possible.
When deleting a contact associated with leads, prevent deletion or require reassignment of its leads first.
Members and Super Admin can create and edit contacts.
6. Lead Management
A Lead represents a specific business opportunity or project.
One contact can have multiple leads.
Only Super Admin can create new leads.
Both Super Admin and Members can edit existing leads.
Lead fields:
Lead ID (automatically generated)
Lead Title
Company Name
Associated Contact (MongoDB reference)
Industry
Website
Lead Source
Pain Points / Requirements
Proposed Solution
Estimated Deal Value (optional)
Priority (High / Medium / Low)
Pipeline Stage
Assigned Team Member
Created By
Created At
Updated At
Next Action
Next Action Due Date
Next Action Assigned To
Next Action Status
Pipeline stages:
New
Researching
Ready for Outreach
Contacted
Follow-up
Engaged
Discovery / Meeting
Proposal / Demo
Negotiation
Won
Lost
On Hold
Features:
Lead listing.
Search leads by company, contact or title.
Filter by pipeline stage.
Filter by priority.
Filter by assigned team member.
Sort by creation and update date.
Table view.
Kanban board grouped by pipeline stage.
Change pipeline stages.
View detailed lead information.
Lead creation must require an associated contact.
Allow the Super Admin to create a new contact during lead creation without leaving the lead creation flow.
Members can select existing contacts or create new contacts, but cannot create leads.
7. Lead Details Page
This is the most important screen of the application.
Make it comprehensive without making it cluttered.
Organise the page into the following sections:
A. Lead Overview
Display:
Lead title.
Company name.
Lead ID.
Pipeline stage.
Priority.
Assigned member.
Creation date.
Last updated date.
Allow authorised users to edit lead information.
B. Contact Information
Display associated contact details:
Name.
Designation.
Email.
Phone.
LinkedIn.
Website.
Provide a link to the contact's profile.
C. Business Requirements
Display:
Industry.
Pain points.
Requirements.
Proposed solution.
Additional notes.
D. Next Action
Every lead should have a clearly visible Next Action section.
Fields:
Action title.
Action description (optional).
Assigned team member.
Due date.
Status (Pending / Completed).
Examples:
Research decision-maker.
Draft personalised outreach email.
Send initial cold email.
Follow up with operations director.
Schedule discovery call.
Prepare proposal.
Features:
Add a next action.
Edit an existing next action.
Change its assigned member.
Reschedule its due date.
Mark it completed.
When an action is completed, preserve its history and allow the user to define the next action.
Show clear indicators:
Overdue.
Due Today.
Upcoming.
Completed.
No Next Action.
Do not automatically mark an action completed just because a new activity is logged.
A lead should never silently disappear from the sales pipeline without a visible next action or an explicit terminal/on-hold status.
E. Activity Timeline
Display the complete chronological history of the lead.
This is a permanent record of everything that has happened.
Every activity must be stored as a separate database record.
Activity fields:
Lead ID.
Activity Type.
Description.
Outcome.
Created By.
Activity Date.
Created At.
Activity types:
Research
Contact Research
Cold Email
Cold Call
LinkedIn Outreach
WhatsApp Outreach
Follow-up
Meeting
Requirement Gathering
Proposal Sent
Demo
Negotiation
Internal Note
Status Update
Other
Display a vertical timeline.
Each entry must show:
Activity type and icon.
Date and time.
Description.
Outcome.
Team member who performed the activity.
Newest activities should appear first.
Allow users to add activities through a simple form or modal.
Allow filtering activities by type.
Do not overwrite or delete previous activity records during normal lead updates.
F. Related Leads
Where relevant, show other leads associated with the same contact.
8. User Management
This section must only be accessible to Super Admin.
Members must not be able to access it through navigation, direct URLs or backend requests.
Features:
Create new team members.
Edit member name.
Edit member email.
Assign Member role.
Activate/deactivate accounts.
View member details.
View leads assigned to each member.
View activities performed by each member.
Only Super Admin can manage users.
Do not allow Members to promote themselves or others to Super Admin.
9. Database Architecture
Use separate MongoDB collections:
users
contacts
leads
activities
Keep the initial architecture simple.
Suggested relationships:
Users:
One user can manage multiple leads.
One user can create multiple activities.
Contacts:
One contact can have multiple leads.
Leads:
One lead belongs to one contact.
One lead has multiple activities.
One lead has one current next action embedded in its document.
Activities:
Every activity belongs to one lead.
Every activity records the user who created it.
Suggested Mongoose models:
User
name
email
passwordHash
role
isActive
mustChangePassword
timestamps
Contact
name
companyName
designation
email
phone
linkedIn
website
location
source
notes
createdBy
timestamps
Lead
leadId
title
companyName
contactId
industry
website
source
painPoints
proposedSolution
estimatedValue
priority
stage
assignedTo
createdBy
nextAction (embedded object)
timestamps
The embedded nextAction should contain:
title
description
assignedTo
dueDate
status
completedAt
Activity
leadId
activityType
description
outcome
createdBy
activityDate
createdAt
Use ObjectId references.
Add indexes for frequently searched fields:
User email.
Contact email and phone.
Lead ID.
Company name.
Pipeline stage.
Assigned member.
Activity leadId and activityDate.
Ensure lead IDs are generated uniquely.
Use database validation and proper error handling.
10. Important Business Rules
A Contact can have multiple Leads.
Every Lead must be associated with a Contact.
Only Super Admin can create Leads.
Members can edit existing Leads.
Members cannot delete Leads.
Every Activity must be linked to a Lead.
Every Activity must record the user who created it.
Previous Activities must remain intact.
Every Lead should clearly display its current Next Action.
Completed Next Actions must preserve their completion information.
Next Action ownership can be different from Lead ownership.
Deactivated users cannot log in.
Members cannot access User Management.
Server-side authorization is mandatory.
Validate all input using Zod.
Protect against accidental duplicate contacts.
Use confirmation dialogs for destructive operations.
11. UI/UX Details
Use shadcn/ui components wherever appropriate.
Include:
Sidebar navigation.
Data tables.
Search and filters.
Dropdowns.
Dialogs and modals.
Toast notifications.
Loading skeletons.
Empty states.
Form validation.
Pagination.
Status badges.
Priority indicators.
Responsive layouts.
Lead listing should display:
Lead ID.
Lead Title.
Company.
Contact Person.
Pipeline Stage.
Priority.
Assigned Member.
Next Action.
Due Date.
Last Updated.
Make the Next Action and its due date clearly visible in the lead listing.
Use consistent date and time formatting.
Ensure the interface remains usable with hundreds or thousands of leads.
12. Project Structure & Code Quality
Use a clean and maintainable project structure.
Separate:
Database connection.
Mongoose models.
Authentication.
Authorization helpers.
Server Actions / API routes.
Validation schemas.
Reusable UI components.
Feature-specific components.
Application pages.
Avoid unnecessarily complex abstractions.
Use reusable functions for role checking and permission validation.
Handle database connection caching correctly in Next.js development environments.
Avoid exposing sensitive environment variables to the client.
13. Development & Delivery Instructions
Before coding:
Inspect the existing project directory.
If a Next.js project exists, work with it.
If empty, initialize a new Next.js application.
Set up MongoDB connectivity.
Create Mongoose schemas.
Implement authentication.
Implement role-based permissions.
Build the dashboard and application shell.
Implement Contacts.
Implement Leads.
Implement Next Action tracking.
Implement Activity Timeline.
Implement User Management.
Test all permissions and CRUD operations.
Ensure the complete application works.
Do not stop after creating the UI.
Every button, form, filter and CRUD operation must work.
Do not use mock data as the final implementation.
Create:
README.md with installation instructions.
.env.example.
Database bootstrap/seed script.
Default Super Admin creation mechanism.
Deployment instructions.
Provide clear instructions for running the application locally.
If any configuration is missing, explain what is required rather than silently creating broken functionality.
Build incrementally and verify each module before moving to the next.
The final application must be a fully functional, secure, lightweight internal Sales CRM for ElqoraLabs.