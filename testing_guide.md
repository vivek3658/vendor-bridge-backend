# VendorBridge Auth, Vendor Management, & Quotation APIs Testing Guide

This guide explains how to test the authentication, vendor management, RFQ, and quotation comparison APIs.

## API Swagger Documentation
Once the server is running, you can access the interactive OpenAPI/Swagger UI at:
👉 **[http://localhost:5000/api-docs](http://localhost:5000/api-docs)**

---

## 1. Quotation & Bidding APIs

### A. Submit Quotation API
* **Endpoint**: `POST /api/quotations`
* **Authorization**: `Bearer <VENDOR_JWT_TOKEN>`
* **Content-Type**: `application/json`

#### Dummy JSON Payload
```json
{
  "rfqId": "6a23c4effa1f6739a196d14a",
  "items": [
    {
      "item": "ThinkPad Laptops",
      "unitPrice": 50000,
      "deliveryDays": 7
    },
    {
      "item": "Type-C USB Hubs",
      "unitPrice": 1500,
      "deliveryDays": 5
    }
  ],
  "taxRate": 18,
  "shippingCost": 1500,
  "notes": "Net 30 days payment terms. Preferred rates."
}
```
*(Calculations for gross total, GST, and net total are run securely on the server before saving).*

### B. List Bids API
* **Endpoint**: `GET /api/quotations`
* **Authorization**: `Bearer <JWT_TOKEN>`
* **Query Parameters**:
  * `rfqId` (Filters bids by a specific RFQ)

*(Security logic: Vendors only see their own bids; Procurement Officers and Admins can see all bids for any RFQ).*

---

## 2. Decision Matrix & Quotation Comparison API (Admin/Officer/Manager Only)

### A. Compare Quotations API (Paginated)
* **Endpoint**: `GET /api/quotations/compare/:rfqId`
* **Authorization**: `Bearer <OFFICER_JWT_TOKEN>`
* **Query Parameters**:
  * `page` (Page index, e.g. `1`)
  * `limit` (Results count, e.g. `3` to display top 3)

#### Example URL
`GET http://localhost:5000/api/quotations/compare/6a23c4effa1f6739a196d14a?page=1&limit=3`

#### Scoring Algorithm (100 Points Total)
* **Price Score (40 Points)**: $(Price_{\min} / Price) \times 40$
* **Vendor Rating Score (20 Points)**: $(Rating / 5) \times 20$
* **Delivery Speed Score (20 Points)**: $(DeliveryDays_{\min} / DeliveryDays) \times 20$
* **Payment Terms Score (20 Points)**: $(T / 90) \times 20$ (T = credit days regex-parsed from Notes, capped at 90 days). If notes do not specify credit days, score is 0.
* **Total Score (100 Points)**: Price Score + Rating Score + Delivery Score + Payment Score. Sorted descending.

---

## 3. Quotation Approval & Purchase Order / Invoice APIs

### A. Approve Quotation API
* **Endpoint**: `PUT /api/quotations/:id/approve`
* **Authorization**: `Bearer <MANAGER_JWT_TOKEN>`
* **Content-Type**: `application/json`
*(Approving a quotation automatically rejects all competitor bids for that RFQ, creates a Purchase Order / Invoice document with CGST/SGST tax split, and notifies the vendor by email. Only Managers and Admins can perform approvals).*

### B. Reject Quotation API
* **Endpoint**: `PUT /api/quotations/:id/reject`
* **Authorization**: `Bearer <MANAGER_JWT_TOKEN>`
*(Only Managers and Admins can perform rejections).*

### C. Mark PO as Paid API
* **Endpoint**: `PUT /api/pos/:id/pay`
* **Authorization**: `Bearer <JWT_TOKEN>`
*(Toggles status from 'Pending Payment' to 'Paid'. Access restricted to Admin, Procurement Officer, and Manager).*

### D. Get PO Detail API
* **Endpoint**: `GET /api/pos/:id`
* **Authorization**: `Bearer <JWT_TOKEN>`
*(Security logic: Vendors can only fetch their own Purchase Orders; Officers/Admins/Managers can fetch any PO).*

### E. List POs API
* **Endpoint**: `GET /api/pos`
* **Authorization**: `Bearer <JWT_TOKEN>`
*(Security logic: Vendors only list their own POs; Officers/Admins/Managers list all).*

---

## 4. Activity Logs & Notifications APIs

### A. Get Activity Timeline API (System Audit Logs)
* **Endpoint**: `GET /api/activities`
* **Authorization**: `Bearer <JWT_TOKEN>`
*(Retrieves chronologically sorted list of all procurement activities. Access restricted to Admin, Procurement Officer, and Manager).*

### B. Get Notifications API (Inbox)
* **Endpoint**: `GET /api/notifications`
* **Authorization**: `Bearer <JWT_TOKEN>`
*(Retrieves personal targeted inbox notifications for the logged-in user, e.g. RFQ invitations, quotation approvals, or payment confirmation updates).*

### C. Mark Notification as Read API
* **Endpoint**: `PUT /api/notifications/:id/read`
* **Authorization**: `Bearer <JWT_TOKEN>`
*(Marks a targeted notification as Read).*
