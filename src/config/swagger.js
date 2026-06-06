const swaggerJSDoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

// Swagger definition configuration
const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'VendorBridge Procurement ERP API Documentation',
      version: '1.0.0',
      description: 'REST API endpoints for VendorBridge Procurement & Vendor Management ERP.',
      contact: {
        name: 'Developer Support',
        email: 'support@vendorbridge.example.com'
      }
    },
    servers: [
      {
        url: `http://localhost:${process.env.PORT || 5000}`,
        description: 'Local development server'
      }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      }
    }
  },
  // Read comments from all routing files under routes directory
  apis: ['./src/routes/*.js']
};

const swaggerSpec = swaggerJSDoc(options);

const setupSwagger = (app) => {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
};

module.exports = setupSwagger;
