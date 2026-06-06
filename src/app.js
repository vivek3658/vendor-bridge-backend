const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const vendorRoutes = require('./routes/vendorRoutes');
const rfqRoutes = require('./routes/rfqRoutes');
const quotationRoutes = require('./routes/quotationRoutes');
const poRoutes = require('./routes/poRoutes');
const activityRoutes = require('./routes/activityRoutes');
const reportRoutes = require('./routes/reportRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const errorHandler = require('./middlewares/errorMiddleware');
const setupSwagger = require('./config/swagger');

const app = express();

// Enable Cross-Origin Resource Sharing
app.use(cors());

// Body parser, with custom limit to prevent payload bloating attacks (Scalability practice)
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Set up Swagger API Documentation
setupSwagger(app);

// Base Route
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'VendorBridge ERP API Service is operational',
    docs: '/api-docs'
  });
});

// Bind API routes
app.use('/api/auth', authRoutes);
app.use('/api/vendors', vendorRoutes);
app.use('/api/rfqs', rfqRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/pos', poRoutes);
app.use('/api', activityRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Fallback Route for Undefined endpoints
app.use((req, res, next) => {
  const error = new Error(`Route ${req.originalUrl} not found`);
  error.statusCode = 404;
  next(error);
});

// Bind Global Error Handler
app.use(errorHandler);

module.exports = app;
