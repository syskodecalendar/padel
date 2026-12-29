import { createRouter } from "../createRouter.js";
import { guestWriteSchema } from "@padel/shared-types";
import { prisma } from "../db.js";
import { requireRole } from "../middleware/auth.js";
import { HttpError } from "../errors/httpError.js";
import { parseOrThrow } from "../utils/parseRequest.js";

const router = createRouter();

router.get("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const guest = await prisma.user.findFirst({
    where: { id: req.params.id, role: "GUEST" },
    include: { guestProfile: true }
  });
  if (!guest) throw HttpError.notFound("Guest not found", "GUEST_NOT_FOUND");
  return res.json(guest);
});

router.put("/:id", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const body = parseOrThrow(guestWriteSchema, req.body ?? {});
  const guest = await prisma.user.update({
    where: { id: req.params.id },
    data: {
      ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
      guestProfile: {
        upsert: {
          create: {
            emailVerified: Boolean(body.emailVerified),
            restrictions: body.restrictions ?? {}
          },
          update: {
            ...(body.emailVerified !== undefined ? { emailVerified: Boolean(body.emailVerified) } : {}),
            ...(body.restrictions !== undefined ? { restrictions: body.restrictions } : {})
          }
        }
      }
    },
    include: { guestProfile: true }
  });
  res.json(guest);
});

router.post("/:id/verify-email", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const guest = await prisma.guestProfile.upsert({
    where: { userId: req.params.id },
    create: { userId: req.params.id, emailVerified: true },
    update: { emailVerified: true }
  });
  res.json(guest);
});

export default router;
