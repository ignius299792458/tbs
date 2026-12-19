# 1. Introduction & System Description

Ticket Booking System (TBS) is a full-stack concert booking app using **Next.js** (React, TypeScript, Tailwind CSS, shadcn/ui), **Node.js** (Express, TypeScript, Prisma), and **PostgreSQL**. Users browse events, hold tickets for 5 minutes, run simulated payments, cancel holds, and look up bookings.

# 2. Support & Contact

For any issues, bugs, or questions, contact:

- **Email:** bogatimahesh.dev@gmail.com
- **Phone:** +977 9865914788

# 3. How to Run ?

`Prerequisites`: _Node.js, npm, and Docker installed : if this all installed then run this scripts file and whole system will be ready._

```sh
chmod +x scripts/boot_whole_system.sh
./scripts/boot_whole_system.sh
```

Then open **`http://localhost:3000`** — the top-right status pill should show a green **API Online** dot confirming the Client, Server and PostgreSQL are connected successfully.

# 4. No Double-Booking : Consistency & Concurrency (Critical)

Design file: [No Double-Booking Design (excalidraw file)](./docs/no-double-booking-design.excalidraw)
![No double-booking design](./docs/no-double-booking-design.png)

# 5. Non-Functional Requirements

All the detail regading the Non-Functional Requirements solutions are included inside `./docs/nfr-arch.md` file at [Non functional Requirement Detail File](./docs/nfr-arch.md)

# 6. Server & Client Side Documentation

- **API documentation (`tbs-api`):** See [`tbs-api/Readme.md`](./tbs-api/Readme.md).
- **Client documentation (`tbs-client`):** See [`tbs-client/readme.md`](./tbs-client/readme.md).

For any issues or doubts, please contact: **bogatimahesh.dev@gmail.com** | **+977 9865914788**
