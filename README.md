# Knot Your Nani - Backend

Backend API for the Knot Your Nani crochet store.

Provides authentication, product management, order management, reviews, wishlist functionality, image uploads, and contact management.

## Features

### Authentication

* User Registration
* User Login
* JWT Authentication
* Role-based Authorization

### Product Management

* Create Product
* Update Product
* Delete Product
* Product Listing
* Featured Products

### Categories

* Create Category
* Update Category
* Delete Category
* Fetch Categories

### Orders

* Create Orders
* WhatsApp Order Integration
* Order Tracking
* Update Order Status
* Customer Order History

### Reviews

* Add Reviews
* Product Ratings
* Review Management

### Wishlist

* Add to Wishlist
* Remove from Wishlist
* Fetch Wishlist

### Contact Management

* Submit Contact Form
* Admin Contact Dashboard

### Image Uploads

* Cloudinary Integration

## Tech Stack

* Node.js
* Express.js
* MongoDB Atlas
* Mongoose
* JWT
* Cloudinary
* Multer
* BcryptJS

## Installation

```bash
git clone <backend-repository-url>
cd crochet-store-backend

npm install
```

## Environment Variables

Create a `.env` file:

```env
PORT=5000

MONGO_URI=YOUR_MONGODB_URI

JWT_SECRET=YOUR_SECRET

CLOUDINARY_CLOUD_NAME=YOUR_CLOUD_NAME
CLOUDINARY_API_KEY=YOUR_API_KEY
CLOUDINARY_API_SECRET=YOUR_API_SECRET

WHATSAPP_NUMBER=YOUR_WHATSAPP_NUMBER
```

## Run Development Server

```bash
npm run dev
```

## Run Production Server

```bash
npm start
```

## API Routes

### Authentication

```text
/api/auth
```

### Products

```text
/api/products
```

### Categories

```text
/api/categories
```

### Orders

```text
/api/orders
```

### Reviews

```text
/api/reviews
```

### Wishlist

```text
/api/wishlist
```

### Contact

```text
/api/contact
```

### Upload

```text
/api/upload
```

## Deployment

Backend deployed on:

* Render
* MongoDB Atlas
* Cloudinary

## Folder Structure

```text
src/
├── config/
├── controllers/
├── middleware/
├── models/
├── routes/
├── utils/
└── app.js
```

## Developer

Developed by Ayush

Project: Knot Your Nani

A full-stack handmade crochet e-commerce platform built for a real small business.