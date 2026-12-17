import { redirect } from "next/navigation"; import { getSession } from "@/lib/auth"; import { CRM } from "@/components/crm";
export const instant = false;
export default async function UsersPage(){ const user=await getSession(); if(!user) redirect("/login"); if(user.role!=="Super Admin") redirect("/"); return <CRM user={user}/> }
