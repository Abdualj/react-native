# Mock Media Server

A simple Express.js server for testing the React Native Media App.

## Features

- ✅ User registration and login
- ✅ JWT authentication
- ✅ File upload (images and videos)
- ✅ Media CRUD operations
- ✅ In-memory storage (data resets on restart)

## Installation

```bash
npm install
```

## Start Server

```bash
npm start
```

Server will run on **http://localhost:3000**

## Test Credentials

Create a new account in the app with:
- **Username**: Min 3 characters
- **Email**: Valid email format
- **Password**: Min 5 chars, must contain uppercase, lowercase, and number
  - Example: `Test123`, `Password1`, `MyPass123`

## API Endpoints

### Users
- `POST /api/users` - Register new user
- `GET /api/users/username/:username` - Check username availability
- `GET /api/users/email/:email` - Check email availability

### Authentication
- `POST /api/auth/login` - Login user
- `GET /api/auth/me` - Get current user (requires token)

### Media
- `GET /api/media` - Get all media
- `GET /api/media/user/:id` - Get user's media
- `POST /api/media/upload` - Upload file
- `POST /api/media` - Create media entry
- `PUT /api/media/:id` - Update media
- `DELETE /api/media/:id` - Delete media

## Notes

- Data is stored in memory and will be lost when server restarts
- Uploaded files are saved in the `uploads/` directory
- JWT tokens expire after 7 days
- CORS is enabled for all origins
