import { redirect } from "next/navigation"; import { getSession } from "@/lib/auth"; import { Login } from "@/components/crm";
export const instant = false;
export default async function LoginPage(){ if(await getSession()) redirect("/"); return <Login/> }
