/**
 * Tenancy demo data (licensing phase 1):
 *
 * - the demo client + head office every existing row belongs to;
 * - the Examora platform owner (no client);
 * - a second client, "Shree Design Academy", with two franchisees (Pune and
 *   Mumbai), its own admin, mentors, students, course, batches and questions,
 *   so client and franchisee separation can be tried with real logins.
 *
 * Re-runnable: every row has a deterministic id and is upserted.
 */
import { DEMO_CLIENT_ID, DEMO_INSTITUTE_ID, runInContext, runWithTenant } from "@examora/tenancy";
import type { PrismaClient, RoleName } from "../generated/client/index.js";
import { deterministicUuid } from "./seed-id.js";

const sid = (label: string) => deterministicUuid("examora-tenants", label);

export const SECOND_CLIENT_ID = sid("client:shree");
export const SHREE_PUNE_ID = sid("institute:shree-pune");
export const SHREE_MUMBAI_ID = sid("institute:shree-mumbai");

/** Starter plans (also created by the licence_plans migration, same ids). Limits: null = none. */
export const PLAN_IDS = {
  starter: "e0a00000-0000-4000-8000-000000000201",
  growth: "e0a00000-0000-4000-8000-000000000202",
  enterprise: "e0a00000-0000-4000-8000-000000000203",
} as const;

async function ensurePlans(prisma: PrismaClient): Promise<void> {
  const plans = [
    {
      id: PLAN_IDS.starter,
      code: "starter",
      name: "Starter",
      description: "One institute getting started",
      priceMonthly: 4999,
      maxInstitutes: 1,
      maxStaffPerInstitute: 5,
      maxStudentsPerInstitute: 150,
      maxMessagesPerMonth: null,
      modules: ["practice", "assignments"],
    },
    {
      id: PLAN_IDS.growth,
      code: "growth",
      name: "Growth",
      description: "A few franchisees with the full teaching toolkit",
      priceMonthly: 14999,
      maxInstitutes: 5,
      maxStaffPerInstitute: 15,
      maxStudentsPerInstitute: 500,
      // For when SMS & WhatsApp is added on.
      maxMessagesPerMonth: 1000,
      modules: ["practice", "assignments", "community", "colleges", "reports"],
    },
    {
      id: PLAN_IDS.enterprise,
      code: "enterprise",
      name: "Enterprise",
      description: "Unlimited franchisees and every module",
      priceMonthly: 39999,
      maxInstitutes: null,
      maxStaffPerInstitute: null,
      maxStudentsPerInstitute: null,
      maxMessagesPerMonth: 5000,
      modules: [
        "practice",
        "assignments",
        "community",
        "colleges",
        "commerce",
        "reports",
        "fees",
        "ptm",
        "parents",
        "messaging",
      ],
    },
  ];
  for (const plan of plans) {
    await prisma.plan.upsert({ where: { id: plan.id }, update: {}, create: plan });
  }
}

/** The demo client and its head office (also created by the tenancy migration). */
export async function ensureDemoClient(prisma: PrismaClient): Promise<void> {
  await ensurePlans(prisma);
  await prisma.client.upsert({
    where: { id: DEMO_CLIENT_ID },
    update: {},
    create: {
      id: DEMO_CLIENT_ID,
      name: "Examora Demo Academy",
      slug: "demo",
      planId: PLAN_IDS.enterprise,
      licenceStartsAt: new Date(),
    },
  });
  await prisma.institute.upsert({
    where: { id: DEMO_INSTITUTE_ID },
    update: {},
    create: {
      id: DEMO_INSTITUTE_ID,
      clientId: DEMO_CLIENT_ID,
      name: "Head office",
      code: "head-office",
      city: "Pune",
      isMain: true,
    },
  });
}

/** owner@examora.test: the Examora team's account. Belongs to no client. */
export async function seedPlatformOwner(
  prisma: PrismaClient,
  roleId: string,
  passwordHash: string,
): Promise<void> {
  await runInContext({ kind: "platform" }, async () => {
    const user = await prisma.user.upsert({
      where: { email: "owner@examora.test" },
      update: { passwordHash },
      create: {
        email: "owner@examora.test",
        passwordHash,
        firstName: "Examora",
        lastName: "Owner",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
      },
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId } },
      update: {},
      create: { userId: user.id, roleId },
    });
  });
}

interface PersonSeed {
  key: string;
  email: string;
  firstName: string;
  lastName: string;
  role: RoleName;
  instituteId: string | null;
}

const PEOPLE: PersonSeed[] = [
  {
    key: "admin",
    email: "admin@shree.test",
    firstName: "Shree",
    lastName: "Admin",
    role: "ADMINISTRATOR",
    instituteId: null,
  },
  {
    key: "mentor-pune",
    email: "mentor.pune@shree.test",
    firstName: "Kavita",
    lastName: "Joshi",
    role: "MENTOR",
    instituteId: SHREE_PUNE_ID,
  },
  {
    key: "mentor-mumbai",
    email: "mentor.mumbai@shree.test",
    firstName: "Rohan",
    lastName: "Mehta",
    role: "MENTOR",
    instituteId: SHREE_MUMBAI_ID,
  },
  ...[
    ["student.pune@shree.test", "Isha", "Kulkarni"],
    ["aditya.pune@shree.test", "Aditya", "Deshpande"],
    ["sneha.pune@shree.test", "Sneha", "Patil"],
  ].map(([email, firstName, lastName], i) => ({
    key: `student-pune-${i}`,
    email: email!,
    firstName: firstName!,
    lastName: lastName!,
    role: "STUDENT" as RoleName,
    instituteId: SHREE_PUNE_ID,
  })),
  ...[
    ["student.mumbai@shree.test", "Zara", "Shaikh"],
    ["vihaan.mumbai@shree.test", "Vihaan", "Rao"],
    ["meera.mumbai@shree.test", "Meera", "Iyer"],
  ].map(([email, firstName, lastName], i) => ({
    key: `student-mumbai-${i}`,
    email: email!,
    firstName: firstName!,
    lastName: lastName!,
    role: "STUDENT" as RoleName,
    instituteId: SHREE_MUMBAI_ID,
  })),
];

const QUESTIONS: { text: string; options: [string, boolean][] }[] = [
  {
    text: "Which drawing tool is best for laying a smooth, even graphite tone?",
    options: [
      ["A blending stump", true],
      ["A technical pen", false],
      ["A palette knife", false],
      ["A ruling pen", false],
    ],
  },
  {
    text: "In one-point perspective, parallel lines going away from the viewer meet at…",
    options: [
      ["The vanishing point on the horizon", true],
      ["The picture plane", false],
      ["The station point", false],
      ["They never meet", false],
    ],
  },
  {
    text: "Which colour pair is complementary?",
    options: [
      ["Blue and orange", true],
      ["Red and orange", false],
      ["Green and blue", false],
      ["Yellow and green", false],
    ],
  },
];

/** A second licence holder with two franchisees. */
export async function seedSecondClient(
  prisma: PrismaClient,
  roleIdByName: Map<RoleName, string>,
  passwordHash: string,
): Promise<void> {
  await prisma.client.upsert({
    where: { id: SECOND_CLIENT_ID },
    update: {},
    create: {
      id: SECOND_CLIENT_ID,
      name: "Shree Design Academy",
      slug: "shree",
      planId: PLAN_IDS.growth,
      licenceStartsAt: new Date("2026-04-01T00:00:00+05:30"),
      licenceEndsAt: new Date("2027-03-31T23:59:59+05:30"),
      brandColor: "rose",
      contactName: "Shree Kulkarni",
      contactEmail: "accounts@shree.test",
      contactPhone: "+91 98220 00000",
    },
  });
  for (const inst of [
    { id: SHREE_PUNE_ID, name: "Pune – FC Road", code: "pune-fc", city: "Pune", isMain: true },
    {
      id: SHREE_MUMBAI_ID,
      name: "Mumbai – Andheri",
      code: "mumbai-andheri",
      city: "Mumbai",
      isMain: false,
    },
  ]) {
    await prisma.institute.upsert({
      where: { id: inst.id },
      update: {},
      create: { ...inst, clientId: SECOND_CLIENT_ID },
    });
  }

  await runWithTenant(SECOND_CLIENT_ID, null, async () => {
    const ids = new Map<string, string>();
    for (const p of PEOPLE) {
      const user = await prisma.user.upsert({
        where: { email: p.email },
        update: { passwordHash, instituteId: p.instituteId },
        create: {
          id: sid(`user:${p.key}`),
          email: p.email,
          passwordHash,
          firstName: p.firstName,
          lastName: p.lastName,
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
          instituteId: p.instituteId,
        },
      });
      ids.set(p.key, user.id);
      const roleId = roleIdByName.get(p.role)!;
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId } },
        update: {},
        create: { userId: user.id, roleId },
      });
      if (p.role === "MENTOR") {
        await prisma.mentorProfile.upsert({
          where: { userId: user.id },
          update: {},
          create: { userId: user.id, specialization: "Design aptitude", maxStudents: 30 },
        });
      }
    }
    const adminId = ids.get("admin")!;

    const categoryId = sid("category:entrance");
    await prisma.category.upsert({
      where: { id: categoryId },
      update: {},
      create: { id: categoryId, name: "Design entrance", slug: "design-entrance" },
    });
    // Same slug as a demo-client course on purpose: slugs are unique per client.
    const courseId = sid("course:nift-2027");
    await prisma.course.upsert({
      where: { id: courseId },
      update: {},
      create: {
        id: courseId,
        title: "NIFT Entrance 2027",
        slug: "demo-foundations-of-fashion-design",
        categoryId,
        status: "PUBLISHED",
        createdById: adminId,
      },
    });
    const subjectId = sid("subject:drawing");
    await prisma.subject.upsert({
      where: { id: subjectId },
      update: {},
      create: { id: subjectId, courseId, title: "Drawing & colour", slug: "drawing-colour" },
    });

    for (const [i, q] of QUESTIONS.entries()) {
      const id = sid(`question:${i}`);
      await prisma.question.upsert({
        where: { id },
        update: {},
        create: {
          id,
          type: "SINGLE_CHOICE",
          difficulty: "EASY",
          text: q.text,
          subjectId,
          status: "PUBLISHED",
          createdById: adminId,
          options: {
            create: q.options.map(([text, isCorrect], position) => ({
              text,
              isCorrect,
              position,
            })),
          },
        },
      });
    }

    const batches = [
      {
        id: sid("batch:pune-weekend"),
        name: "NIFT 2027 – Pune Weekend",
        batch: "Weekend",
        instituteId: SHREE_PUNE_ID,
        mentor: "mentor-pune",
        students: ["student-pune-0", "student-pune-1", "student-pune-2"],
        schedule: [
          { day: 6, start: "10:00", end: "13:00" },
          { day: 0, start: "10:00", end: "13:00" },
        ],
      },
      {
        id: sid("batch:mumbai-evening"),
        name: "NIFT 2027 – Mumbai Evening",
        batch: "Evening",
        instituteId: SHREE_MUMBAI_ID,
        mentor: "mentor-mumbai",
        students: ["student-mumbai-0", "student-mumbai-1", "student-mumbai-2"],
        schedule: [
          { day: 2, start: "18:00", end: "20:00" },
          { day: 4, start: "18:00", end: "20:00" },
        ],
      },
    ];
    for (const b of batches) {
      await prisma.cohort.upsert({
        where: { id: b.id },
        update: {},
        create: {
          id: b.id,
          name: b.name,
          batch: b.batch,
          courseId,
          instituteId: b.instituteId,
          mode: "OFFLINE",
          schedule: b.schedule,
        },
      });
      await prisma.cohortMentor.upsert({
        where: { cohortId_mentorId: { cohortId: b.id, mentorId: ids.get(b.mentor)! } },
        update: {},
        create: { cohortId: b.id, mentorId: ids.get(b.mentor)!, role: "PRIMARY" },
      });
      await prisma.cohortMember.createMany({
        data: b.students.map((s) => ({ cohortId: b.id, userId: ids.get(s)! })),
        skipDuplicates: true,
      });
    }
  });
}
