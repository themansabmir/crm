import { redirect } from "next/navigation"; import { getSession } from "@/lib/auth"; import { CRM } from "@/components/crm";
export const instant = false;
export default async function SettingsPage(){ const user=await getSession(); if(!user) redirect("/login"); return <CRM user={user}/> }
