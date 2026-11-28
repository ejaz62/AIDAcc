import { toNextJsHandler } from "better-auth/next-js";
import { getStudentAuth } from "@/lib/student-auth";

/** Google sign-in endpoints for the Student Portal (sign-in, callback, session, sign-out). */
export async function GET(request: Request) {
  return toNextJsHandler(getStudentAuth()).GET(request);
}

export async function POST(request: Request) {
  return toNextJsHandler(getStudentAuth()).POST(request);
}
