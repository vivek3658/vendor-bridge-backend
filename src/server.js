require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');

// Handle uncaught exceptions (prevent server crash silently)
process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION! Shutting down gracefully...');
  console.error(err.name, err.message, err.stack);
  process.exit(1);
});

// Connect to MongoDB Database
connectDB();

const PORT = process.env.PORT || 5000;

// Start Server listening
const server = app.listen(PORT, () => {
  console.log(`========================================`);
  console.log(` VendorBridge Server Running `);
  console.log(` Port: ${PORT}`);
  console.log(` Environment: ${process.env.NODE_ENV}`);
  console.log(` Swagger Docs: http://localhost:${PORT}/api-docs`);
  console.log(`========================================`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION! Shutting down gracefully...');
  console.error(err.name, err.message);
  server.close(() => {
    process.exit(1);
  });
});
