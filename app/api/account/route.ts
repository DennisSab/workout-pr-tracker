import prisma from "@/lib/prisma";
import { POLICIES, rateLimit, userSubject } from "@/lib/rate-limit";
import { getAuthenticatedUserId } from "@/lib/auth-user";
import { readJsonBody, unauthorizedResponse } from "@/lib/api-responses";
import { rejectCrossOriginRequest } from "@/lib/request-origin";
import { DELETE_CONFIRMATION, deleteUserAccount } from "@/lib/account-data";

// Deletes the signed-in user's own account. There is no id parameter: the
// only account that can be deleted is the one in the session.
export async function DELETE(req: Request) {
  const crossOrigin = rejectCrossOriginRequest(req);
  if (crossOrigin) {
    return crossOrigin;
  }

  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return unauthorizedResponse();
  }

  const limited = await rateLimit(prisma, POLICIES.write, userSubject(userId));
  if (limited) {
    return limited;
  }

  const body = await readJsonBody(req);
  if (!body.success) {
    return body.response;
  }
  if (body.data.confirm !== DELETE_CONFIRMATION) {
    return Response.json(
      { error: `Type ${DELETE_CONFIRMATION} to confirm.` },
      { status: 400 }
    );
  }

  const deleted = await deleteUserAccount(prisma, userId);
  return Response.json({ success: true, deleted });
}
