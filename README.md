# SpendSense

[![Flutter](https://img.shields.io/badge/Flutter-Dart-02569B?logo=flutter)](https://flutter.dev)
[![Node.js](https://img.shields.io/badge/Node.js-Express_5-339933?logo=nodedotjs&logoColor=white)](https://expressjs.com)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)](https://mongoosejs.com)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

SpendSense is a full-stack expense tracker. You can log income and expenses, see where your money goes, and split shared costs with friends. The app is built with Flutter and runs on a custom REST API built with Node.js, Express and MongoDB.

[Website](https://priyansh956.github.io/SpendSense-site/) · [Case study](https://priyansh956.github.io/portfolio-website/projects/spendsense/)

## Features

- **Transactions:** add, edit and delete income and expenses with an amount, title, category, date and note
- **Custom categories:** choose and edit the categories you track
- **Summaries:** spending charts and category breakdowns over time
- **Friends:** send, accept and reject friend requests
- **Split expenses:** share a cost, track who has paid, and settle automatically once everyone has
- **Accounts:** sign-up and login with hashed passwords and JWT sessions, and password reset with an emailed code

## Screenshots

<p align="center">
  <img src="images/expense_summary_page_img.png" width="230" alt="Expense summary">
  <img src="images/category_breakdown_page_img.png" width="230" alt="Category breakdown">
  <img src="images/spending_summary__monthly_page_img.png" width="230" alt="Monthly spending summary">
</p>
<p align="center">
  <img src="images/add_transactions_expense_page_img.png" width="230" alt="Add an expense">
  <img src="images/add_transactions__income_page_img.png" width="230" alt="Add income">
  <img src="images/profile_page_top_img.png" width="230" alt="Profile">
</p>

## Architecture

```mermaid
flowchart LR
  A[Flutter screens] --> B[Providers]
  B --> C[API services]
  C -->|REST, JSON, JWT| D[Express routes]
  D --> E[Auth middleware]
  E --> F[Controllers]
  F --> G[Mongoose models]
  G --> H[(MongoDB)]
```

| Layer | Technology |
|---|---|
| Mobile app | Flutter, Dart, Provider, fl_chart |
| API | Node.js, Express 5 |
| Database | MongoDB with Mongoose |
| Auth | JWT (7-day expiry), bcrypt |
| Email | Brevo |
| Hosting | Render |

The first version used Firebase Authentication and Firestore. I replaced them with this API to control the data model and business logic myself.

## API

All routes need an `Authorization: Bearer <token>` header, except sign-up, login and password reset.

| Method | Route | Purpose |
|---|---|---|
| POST | `/auth/signup` | Create an account |
| POST | `/auth/login` | Log in and get a token |
| POST | `/auth/forgot-password` | Email a 6-digit reset code |
| POST | `/auth/reset-password` | Set a new password with the code |
| GET | `/auth/me` | Current user |
| PATCH | `/auth/categories` | Update categories |
| GET, POST | `/transactions/expenditure` | List (`page`, `limit`, `category`) or add transactions |
| GET, PATCH, DELETE | `/transactions/expenditure/:id` | Read, edit or delete a transaction |
| GET | `/friends/list` | List friends |
| GET, POST | `/friends/requests` | List or send friend requests |
| GET | `/friends/requests/incoming` | Incoming requests |
| GET | `/friends/requests/outgoing` | Outgoing requests |
| POST | `/friends/requests/:id/accept` | Accept a request |
| POST | `/friends/requests/:id/reject` | Reject a request |
| DELETE | `/friends/:friendUid` | Remove a friend |
| GET, POST | `/splitwise/expenses` | List or create split expenses |
| PATCH | `/splitwise/expenses/:id/participants/:participantUid/paid` | Mark a participant as paid |
| PATCH | `/splitwise/expenses/:id/settle` | Settle an expense |
| DELETE | `/splitwise/expenses/:id` | Delete a split expense |

## Run it locally

You need the Flutter SDK (Dart 3.10.7 or later), Node.js and a MongoDB database.

```bash
git clone https://github.com/Priyansh956/SpendSense.git
cd SpendSense
```

**1. Start the API**

```bash
cd "expense tracker api"
npm install
```

Create a `.env` file in that folder:

```env
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=a_long_random_string
PORT=8000

# Optional: needed for password reset emails (https://www.brevo.com)
BREVO_API_KEY=your_brevo_api_key
MAIL_FROM=a_sender_address_verified_in_brevo
```

```bash
npm run dev
```

**2. Run the app**

Set `baseUrl` in `lib/services/api_service.dart` to your API. From an Android emulator, use `http://10.0.2.2:8000`. Then, from the project root:

```bash
flutter pub get
flutter run
```

## Project structure

```text
lib/                    Flutter app
  models/               Data models
  providers/            State management
  screens/              UI
  services/             API clients
expense tracker api/    REST API
  controllers/          Request handlers
  middleware/           Auth and error handling
  models/               Mongoose schemas
  routes/               Route definitions
```

## Roadmap

- Check on the server that split shares add up to the total
- Automated tests for the API and split logic
- Push notifications for friend requests

## License

[MIT](LICENSE)
