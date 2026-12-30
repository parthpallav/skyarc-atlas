// Creates the site operator login. Run from services/api:
//   SITEOP_EMAIL=... SITEOP_PASSWORD=... node - < ../../scripts/create-site-operator.cjs
// An account that already exists is left as it is.
const { PrismaClient } = require("@prisma/client");
const argon2 = require("argon2");

async function main() {
  const email = (process.env.SITEOP_EMAIL || "").trim().toLowerCase();
  const password = process.env.SITEOP_PASSWORD || "";
  if (!email || password.length < 8) throw new Error("Set SITEOP_EMAIL and SITEOP_PASSWORD (8 characters or more).");
  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return console.log(`${email} already exists with role ${existing.role}; nothing changed.`);
    const owner = await prisma.user.findFirst({ where: { role: "SUPERADMIN" }, select: { organizationId: true } });
    await prisma.user.create({
      data: { email, name: "Site Operator", role: "SITE_OPERATOR", organizationId: owner?.organizationId ?? null, passwordHash: await argon2.hash(password) },
    });
    console.log(`Created ${email} as SITE_OPERATOR.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
