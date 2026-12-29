import { createRouter } from "../createRouter.js";
import { requireRole } from "../middleware/auth.js";
import { loadAdminBootstrap } from "../services/adminBootstrapService.js";

const router = createRouter();

router.get("/bootstrap", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const payload = await loadAdminBootstrap({
    user: req.user,
    includeParam: req.query.include
  });
  res.json(payload);
});

export default router;
