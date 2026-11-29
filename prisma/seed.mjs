import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const COLORS = ["#0E6E78", "#EF6461", "#B9852A", "#2E9E6B", "#5B6CF0", "#C0559B"];

async function main() {
  // Fresh demo trip each run.
  await prisma.trip.deleteMany({ where: { slug: { startsWith: "goa-reunion-2026-demo" } } });

  const trip = await prisma.trip.create({
    data: {
      slug: "goa-reunion-2026-demo",
      name: "Goa Reunion 2026",
      type: "reunion",
      destination: "Goa, India",
      startDate: new Date("2026-02-12"),
      endDate: new Date("2026-02-16"),
      members: {
        create: [
          { name: "Sanjay Negi", role: "coordinator", avatarColor: COLORS[0] },
          { name: "Priya Anand", role: "participant", avatarColor: COLORS[1] },
          { name: "Rohit Kapoor", role: "participant", avatarColor: COLORS[2] },
          { name: "Meera Iyer", role: "participant", avatarColor: COLORS[3] },
          { name: "Dev Sharma", role: "participant", avatarColor: COLORS[4] },
        ],
      },
    },
    include: { members: true },
  });

  const [sanjay, priya, rohit, meera, dev] = trip.members;

  const opt1 = await prisma.pollOption.create({
    data: { tripId: trip.id, label: "12–16 Feb", startDate: new Date("2026-02-12"), endDate: new Date("2026-02-16") },
  });
  const opt2 = await prisma.pollOption.create({
    data: { tripId: trip.id, label: "19–23 Feb", startDate: new Date("2026-02-19"), endDate: new Date("2026-02-23") },
  });

  await prisma.pollVote.createMany({
    data: [
      { optionId: opt1.id, memberId: sanjay.id },
      { optionId: opt1.id, memberId: priya.id },
      { optionId: opt1.id, memberId: rohit.id },
      { optionId: opt1.id, memberId: meera.id },
      { optionId: opt2.id, memberId: dev.id },
    ],
  });

  // A couple of expenses, split equally.
  async function addExpense(desc, amount, paidBy) {
    const cents = amount * 100;
    const base = Math.floor(cents / trip.members.length);
    let rem = cents - base * trip.members.length;
    await prisma.expense.create({
      data: {
        tripId: trip.id,
        description: desc,
        amountCents: cents,
        paidById: paidBy.id,
        shares: {
          create: trip.members.map((m) => {
            const extra = rem > 0 ? 1 : 0;
            rem -= extra;
            return { memberId: m.id, amountCents: base + extra };
          }),
        },
      },
    });
  }

  await addExpense("Villa deposit", 9000, meera);
  await addExpense("Sunset cruise (5 tickets)", 6500, sanjay);

  console.log(`\n✅ Seeded demo trip. Visit:  http://localhost:3000/t/${trip.slug}\n`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
