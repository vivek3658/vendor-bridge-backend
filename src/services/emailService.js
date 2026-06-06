const nodemailer = require('nodemailer');

// Check if SMTP environment configurations are available
const hasSmtpCredentials = () => {
  return (
    process.env.SMTP_HOST &&
    process.env.SMTP_PORT &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  );
};

/**
 * Dispatch RFQ invitation notification to Vendor
 * @param {object} vendor - Mongoose User document for the vendor
 * @param {object} rfq - Mongoose RFQ document details
 */
const sendRfqInvitation = async (vendor, rfq) => {
  const fromEmail = process.env.FROM_EMAIL || 'noreply@vendorbridge.com';
  
  const mailOptions = {
    from: `"VendorBridge Procurement" <${fromEmail}>`,
    to: vendor.email,
    subject: `[Invitation] Request For Quotation: ${rfq.rfqNumber}`,
    text: `Hello ${vendor.firstName} ${vendor.lastName},\n\nYou have been invited to submit a quotation for the following RFQ:\n\nRFQ Number: ${rfq.rfqNumber}\nTitle: ${rfq.title}\nDeadline: ${new Date(rfq.deadline).toLocaleString()}\nDescription: ${rfq.description || 'No description'}\n\nPlease submit your quotation before the deadline.\n\nBest regards,\nProcurement Team`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #E2E8F0; border-radius: 8px;">
        <h2 style="color: #4F46E5; border-bottom: 2px solid #E2E8F0; padding-bottom: 12px; margin-top: 0;">New Request For Quotation</h2>
        <p>Hello <strong>${vendor.firstName} ${vendor.lastName}</strong>,</p>
        <p>You have been assigned to participate in a new procurement request:</p>
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
          <tr>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7; font-weight: bold; width: 30%;">RFQ Number:</td>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7;">${rfq.rfqNumber}</td>
          </tr>
          <tr>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7; font-weight: bold;">Title:</td>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7;">${rfq.title}</td>
          </tr>
          <tr>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7; font-weight: bold;">Deadline:</td>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7; color: #EF4444; font-weight: bold;">${new Date(rfq.deadline).toLocaleString()}</td>
          </tr>
        </table>
        <p><strong>Description:</strong><br>${rfq.description || 'No description provided.'}</p>
        <p style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #E2E8F0; font-size: 12px; color: #64748B; text-align: center;">
          Please log in to the VendorBridge portal to view details and submit your quotation.
        </p>
      </div>
    `.trim()
  };

  if (hasSmtpCredentials()) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT, 10),
        secure: parseInt(process.env.SMTP_PORT, 10) === 465,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        },
        tls: {
          rejectUnauthorized: false
        }
      });

      const info = await transporter.sendMail(mailOptions);
      console.log(`[SMTP] Email invitation successfully sent to ${vendor.email}. MessageId: ${info.messageId}`);
      return info;
    } catch (error) {
      console.error(`[SMTP-ERROR] Failed to send email to ${vendor.email}:`, error.message);
    }
  }

  // Developer Logging Fallback (extremely useful for test scripts and offline verification)
  console.log(`\n=================== [MOCK EMAIL SENT] ===================`);
  console.log(`To:      ${mailOptions.to}`);
  console.log(`Subject: ${mailOptions.subject}`);
  console.log(`Text Body:`);
  console.log(mailOptions.text);
  console.log(`==========================================================\n`);
  
  return { mock: true, recipient: vendor.email };
};

/**
 * Dispatch Quotation Approval notification to Vendor
 * @param {object} vendor - Mongoose User document for the vendor
 * @param {object} quotation - Mongoose Quotation document details
 * @param {object} po - Mongoose PurchaseOrder document details
 */
const sendQuotationApproval = async (vendor, quotation, po) => {
  const fromEmail = process.env.FROM_EMAIL || 'noreply@vendorbridge.com';
  
  const mailOptions = {
    from: `"VendorBridge Procurement" <${fromEmail}>`,
    to: vendor.email,
    subject: `[Approved] Quotation Approved: ${quotation.quotationNumber}`,
    text: `Hello ${vendor.firstName} ${vendor.lastName},\n\nWe are pleased to inform you that your quotation ${quotation.quotationNumber} has been APPROVED.\n\nPurchase Order Details:\nPO Number: ${po.poNumber}\nGrand Total: INR ${po.grandTotal}\nDue Date: ${new Date(po.dueDate).toLocaleDateString()}\n\nPlease log in to the portal to view the purchase order and invoice.\n\nBest regards,\nProcurement Team`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #E2E8F0; border-radius: 8px;">
        <h2 style="color: #10B981; border-bottom: 2px solid #E2E8F0; padding-bottom: 12px; margin-top: 0;">Quotation Approved!</h2>
        <p>Hello <strong>${vendor.firstName} ${vendor.lastName}</strong>,</p>
        <p>We are pleased to inform you that your quotation has been approved and a Purchase Order has been generated.</p>
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
          <tr>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7; font-weight: bold; width: 40%;">Quotation Number:</td>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7;">${quotation.quotationNumber}</td>
          </tr>
          <tr>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7; font-weight: bold;">Purchase Order Number:</td>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7; font-weight: bold; color: #4F46E5;">${po.poNumber}</td>
          </tr>
          <tr>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7; font-weight: bold;">Grand Total:</td>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7; font-weight: bold;">INR ${po.grandTotal}</td>
          </tr>
          <tr>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7; font-weight: bold;">Due Date:</td>
            <td style="padding: 10px; border-bottom: 1px solid #EDF2F7; color: #EF4444; font-weight: bold;">${new Date(po.dueDate).toLocaleDateString()}</td>
          </tr>
        </table>
        <p style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #E2E8F0; font-size: 12px; color: #64748B; text-align: center;">
          Please log in to the VendorBridge portal to view the purchase order and invoice details.
        </p>
      </div>
    `.trim()
  };

  if (hasSmtpCredentials()) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT, 10),
        secure: parseInt(process.env.SMTP_PORT, 10) === 465,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        },
        tls: {
          rejectUnauthorized: false
        }
      });

      const info = await transporter.sendMail(mailOptions);
      console.log(`[SMTP] Quotation approval email successfully sent to ${vendor.email}. MessageId: ${info.messageId}`);
      return info;
    } catch (error) {
      console.error(`[SMTP-ERROR] Failed to send email to ${vendor.email}:`, error.message);
    }
  }

  // Developer Logging Fallback
  console.log(`\n=================== [MOCK EMAIL SENT] ===================`);
  console.log(`To:      ${mailOptions.to}`);
  console.log(`Subject: ${mailOptions.subject}`);
  console.log(`Text Body:`);
  console.log(mailOptions.text);
  console.log(`==========================================================\n`);
  
  return { mock: true, recipient: vendor.email };
};

/**
 * Dispatch Invoice / Purchase Order notification to Vendor
 * @param {object} vendor - Mongoose User document for the vendor
 * @param {object} po - Mongoose PurchaseOrder document details
 */
const sendInvoiceEmail = async (vendor, po) => {
  const fromEmail = process.env.FROM_EMAIL || 'noreply@vendorbridge.com';
  const invNumber = `INV-${po.poNumber.substring(3)}`;
  
  // Create items table HTML
  let itemsHtml = '';
  po.items.forEach(item => {
    itemsHtml += `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #EDF2F7;">${item.item}</td>
        <td style="padding: 8px; border-bottom: 1px solid #EDF2F7; text-align: center;">${item.quantity} ${item.unit || ''}</td>
        <td style="padding: 8px; border-bottom: 1px solid #EDF2F7; text-align: right;">INR ${item.unitPrice.toLocaleString()}</td>
        <td style="padding: 8px; border-bottom: 1px solid #EDF2F7; text-align: right;">INR ${item.itemTotal.toLocaleString()}</td>
      </tr>
    `;
  });

  const mailOptions = {
    from: `"VendorBridge Finance" <${fromEmail}>`,
    to: vendor.email,
    subject: `[Invoice] Purchase Order & Invoice: ${po.poNumber}`,
    text: `Hello ${vendor.firstName} ${vendor.lastName},\n\nPlease find the purchase order and invoice details below:\n\nPO Number: ${po.poNumber}\nInvoice Number: ${invNumber}\nGrand Total: INR ${po.grandTotal.toLocaleString()}\nStatus: ${po.status}\n\nThank you for doing business with us!\n\nBest regards,\nFinance Team`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #E2E8F0; border-radius: 8px;">
        <h2 style="color: #4F46E5; border-bottom: 2px solid #E2E8F0; padding-bottom: 12px; margin-top: 0;">Purchase Order & Invoice</h2>
        <p>Hello <strong>${vendor.firstName} ${vendor.lastName}</strong>,</p>
        <p>Below is the detailed Purchase Order & Invoice:</p>
        
        <table style="width: 100%; border-collapse: collapse; margin: 15px 0;">
          <tr>
            <td style="padding: 6px 0; font-weight: bold; width: 40%;">PO Number:</td>
            <td style="padding: 6px 0;">${po.poNumber}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: bold;">Invoice Number:</td>
            <td style="padding: 6px 0;">${invNumber}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; font-weight: bold;">Status:</td>
            <td style="padding: 6px 0; font-weight: bold; color: ${po.status === 'Paid' ? '#10B981' : '#F59E0B'}">${po.status}</td>
          </tr>
        </table>

        <h3 style="color: #1E293B; margin-top: 25px;">Items</h3>
        <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
          <thead>
            <tr style="background-color: #F8FAFC;">
              <th style="padding: 8px; text-align: left; border-bottom: 2px solid #E2E8F0; font-size: 12px;">Item</th>
              <th style="padding: 8px; text-align: center; border-bottom: 2px solid #E2E8F0; font-size: 12px;">Qty</th>
              <th style="padding: 8px; text-align: right; border-bottom: 2px solid #E2E8F0; font-size: 12px;">Unit Price</th>
              <th style="padding: 8px; text-align: right; border-bottom: 2px solid #E2E8F0; font-size: 12px;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
            <tr>
              <td colspan="2" style="border: none;"></td>
              <td style="padding: 8px; font-weight: bold; text-align: right; border-top: 2px solid #E2E8F0;">Subtotal:</td>
              <td style="padding: 8px; text-align: right; border-top: 2px solid #E2E8F0;">INR ${po.subtotal.toLocaleString()}</td>
            </tr>
            <tr>
              <td colspan="2" style="border: none;"></td>
              <td style="padding: 8px; font-weight: bold; text-align: right;">CGST (${po.cgstRate}%):</td>
              <td style="padding: 8px; text-align: right;">INR ${po.cgstAmount.toLocaleString()}</td>
            </tr>
            <tr>
              <td colspan="2" style="border: none;"></td>
              <td style="padding: 8px; font-weight: bold; text-align: right;">SGST (${po.sgstRate}%):</td>
              <td style="padding: 8px; text-align: right;">INR ${po.sgstAmount.toLocaleString()}</td>
            </tr>
            ${po.shippingCost > 0 ? `
            <tr>
              <td colspan="2" style="border: none;"></td>
              <td style="padding: 8px; font-weight: bold; text-align: right;">Shipping:</td>
              <td style="padding: 8px; text-align: right;">INR ${po.shippingCost.toLocaleString()}</td>
            </tr>
            ` : ''}
            <tr style="font-size: 16px; font-weight: bold; color: #4F46E5;">
              <td colspan="2" style="border: none;"></td>
              <td style="padding: 8px; text-align: right; border-top: 2px solid #4F46E5;">Grand Total:</td>
              <td style="padding: 8px; text-align: right; border-top: 2px solid #4F46E5;">INR ${po.grandTotal.toLocaleString()}</td>
            </tr>
          </tbody>
        </table>

        <p style="margin-top: 35px; padding-top: 20px; border-top: 1px solid #E2E8F0; font-size: 12px; color: #64748B; text-align: center;">
          This is an automatically generated document from VendorBridge ERP system.
        </p>
      </div>
    `.trim()
  };

  if (hasSmtpCredentials()) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT, 10),
        secure: parseInt(process.env.SMTP_PORT, 10) === 465,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        },
        tls: {
          rejectUnauthorized: false
        }
      });

      const info = await transporter.sendMail(mailOptions);
      console.log(`[SMTP] Invoice email successfully sent to ${vendor.email}. MessageId: ${info.messageId}`);
      return info;
    } catch (error) {
      console.error(`[SMTP-ERROR] Failed to send email to ${vendor.email}:`, error.message);
    }
  }

  // Fallback
  console.log(`\n=================== [MOCK INVOICE EMAIL SENT] ===================`);
  console.log(`To:      ${mailOptions.to}`);
  console.log(`Subject: ${mailOptions.subject}`);
  console.log(`Text Body:`);
  console.log(mailOptions.text);
  console.log(`==================================================================\n`);

  return { mock: true, recipient: vendor.email };
};

module.exports = { sendRfqInvitation, sendQuotationApproval, sendInvoiceEmail };
