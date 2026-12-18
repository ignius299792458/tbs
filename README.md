# 1. Introduction & System Description

Ticket Booking System (TBS) is a full-stack concert booking app using **Next.js** (React, TypeScript, Tailwind CSS, shadcn/ui), **Node.js** (Express, TypeScript, Prisma), and **PostgreSQL**. Users browse events, hold tickets for 5 minutes, run simulated payments, cancel holds, and look up bookings.

# 2. How to Run ? -> only flow these steps

`Prerequisites`: _Node.js, npm, and Docker installed : if this all installed then run this scripts file and whole system will be ready._

```sh
chmod +x scripts/boot_whole_system.sh
./scripts/boot_whole_system.sh
```

Then open **`http://localhost:3000`** — the top-right status pill should show a green **API Online** dot confirming the Client, Server and PostgreSQL are connected successfully.
