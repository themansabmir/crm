import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Lead, Project, User } from "@/lib/models";
import { requireUser } from "@/lib/auth";

export async function GET() {
  try {
    await requireUser(); await connectDB();
    const [users, projects, leads] = await Promise.all([
      User.find({ isActive: true }).select("name email role").sort({ name: 1 }).lean(),
      Project.find({ status: "Active" }).select("name lists").lean(),
      Lead.find({ stage: { $nin: ["Won", "Lost"] } }).select("assignedTo estimatedValue").lean(),
    ]);
    const now = new Date(); now.setHours(0, 0, 0, 0); const week = new Date(now); week.setDate(week.getDate() + 7);
    const tasks = projects.flatMap(project => (project.lists || []).flatMap(list => (list.tasks || []).map(task => ({ ...task, projectName: project.name, listName: list.name }))));
    const workload = users.map(user => {
      const assigned = tasks.filter(task => String(task.assigneeId || "") === String(user._id) && task.status !== "Done");
      const overdue = assigned.filter(task => task.dueDate && new Date(task.dueDate) < now).length;
      const dueThisWeek = assigned.filter(task => task.dueDate && new Date(task.dueDate) >= now && new Date(task.dueDate) < week).length;
      const hours = assigned.reduce((sum, task) => sum + (Number(task.estHours) || 0), 0);
      const pipeline = leads.filter(lead => String(lead.assignedTo || "") === String(user._id)).reduce((sum, lead) => sum + (Number(lead.estimatedValue) || 0), 0);
      return { id: String(user._id), name: user.name, email: user.email, role: user.role, openTasks: assigned.length, overdue, dueThisWeek, estimatedHours: hours, pipelineValue: pipeline };
    });
    return NextResponse.json(workload);
  } catch (error) { return NextResponse.json({ error: String(error) }, { status: 401 }); }
}
