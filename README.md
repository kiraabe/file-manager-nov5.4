# Addis Ababa City Administration
## Landholding Registration & Information Agency - FileVault System

A comprehensive, production-ready administrative dashboard and file management system built specifically for the Addis Ababa City Administration's Landholding Registration & Information Agency.

![Admin Dashboard](https://img.shields.io/badge/Status-Production%20Ready-green)
![Security](https://img.shields.io/badge/Security-Enhanced-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-100%25-blue)

## 🏛️ Overview

This system provides a secure, scalable solution for managing landholding registration documents, user accounts, and administrative operations for the Addis Ababa City Administration.

### Key Features

- **🔐 Advanced Security System** with real-time threat monitoring
- **👥 Multi-Department User Management** 
- **📊 Comprehensive Analytics & Reporting**
- **📁 Secure File Management** with role-based access
- **🌍 Global IP Geolocation Tracking**
- **🚨 Real-time Security Alerts & Monitoring**
- **📈 Advanced Data Export & Analytics**

## 🛠️ Tech Stack

### Frontend
- **React 18** with TypeScript
- **React Router 6** (SPA mode)
- **TailwindCSS 3** for styling
- **Radix UI** component library
- **Vite** for development and building
- **Recharts** for data visualization

### Backend
- **Node.js** with Express
- **SQLite3** database with Sequelize ORM
- **Redis** for session management and caching
- **JWT** authentication with enhanced security
- **Axios** for HTTP requests
- **Multer** for file uploads

### Security Features
- **Enhanced Password Security** with complexity requirements
- **Multi-factor Authentication** support
- **Real-time Login Tracking** with browser fingerprinting
- **IP Geolocation** monitoring
- **Automated Account Lockout** protection
- **Security Audit Logging**

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- npm or yarn
- SQLite3

### Installation

1. **Clone the repository**
   ```bash
   git clone [repository-url]
   cd addis-ababa-landholding
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Initialize the database**
   ```bash
   npm run setup
   ```

4. **Start development server**
   ```bash
   npm run dev
   ```

5. **Access the application**
   - Frontend: `http://localhost:8080`
   - Admin Panel: Login with admin credentials

## 📋 Admin Dashboard Features

### 🔍 Security Overview
- **Real-time Security Monitoring**
- **Failed Login Attempts** with geolocation
- **Account Lockout Management** 
- **Security Alerts & Threats**
- **Browser & Device Tracking**

### 👥 User Management
- **Multi-department User System**
- **Role-based Access Control**
- **User Activity Monitoring**
- **Profile Management**
- **Bulk User Operations**

### 📊 Analytics & Reporting
- **System Usage Analytics**
- **Department-wise Statistics**
- **File Activity Reports**
- **Storage Usage Monitoring**
- **Monthly Activity Trends**
- **Export to CSV/Excel**

### 🗂️ File Management
- **Secure File Upload & Storage**
- **Department-wise Organization**
- **File Sharing & Permissions**
- **Version Control**
- **Audit Trail for File Access**

### ⚙️ System Administration
- **Global Settings Management**
- **Backup & Recovery**
- **System Health Monitoring**
- **Maintenance Mode**
- **Cloud Storage Integration**

## 🏢 Department Structure

The system supports hierarchical department management:

- **Main Office**
  - Registration Department
  - Information Management Department
  - Legal Affairs Department
  - Technical Support Department

Each department has its own:
- User management
- File storage quotas
- Access permissions
- Activity monitoring

## 🔐 Security Features

### Authentication & Authorization
- **JWT-based Authentication** with secure token management
- **Role-based Access Control** (Admin, Manager, User)
- **Department-based Permissions**
- **Session Management** with automatic timeout

### Security Monitoring
- **Real-time Login Tracking** with:
  - IP geolocation (city, country)
  - Browser detection and version
  - Device fingerprinting
  - Suspicious activity detection

### Protection Mechanisms
- **Account Lockout** after failed attempts
- **Password Complexity** requirements
- **Brute Force Protection**
- **Security Audit Logging**
- **Automated Threat Detection**

## 📊 Analytics & Reporting

### Available Reports
- **User Activity Reports**
- **File Access Logs** 
- **Security Incident Reports**
- **Storage Usage Analytics**
- **Department Performance Metrics**
- **System Health Reports**

### Export Formats
- CSV
- Excel (XLSX)
- PDF Reports
- JSON Data Export

## 🛡️ Security Compliance

The system implements security best practices for government applications:
- **Data Encryption** at rest and in transit
- **Audit Trail** for all user actions
- **Access Logging** with IP tracking
- **Secure File Storage** with permissions
- **Regular Security Monitoring**

## 🔧 Configuration

### Environment Variables
```env
# Database
DB_HOST=localhost
DB_NAME=landholding_db
DB_USER=admin
DB_PASS=secure_password

# Redis (for session management)
REDIS_URL=redis://localhost:6379

# Email Configuration
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=admin@addisababa.gov.et
SMTP_PASS=email_password

# File Storage
UPLOAD_DIR=./uploads
MAX_FILE_SIZE=50MB

# Security
JWT_SECRET=your_secure_jwt_secret
SESSION_TIMEOUT=24h
```

### Admin Account Setup
Default admin credentials (change after first login):
- **Email**: `admin@addisababa.gov.et`
- **Password**: `AdminPass123!`

## 📁 Project Structure

```
├── client/                    # React frontend application
│   ├── components/           # Reusable UI components
│   │   ├── admin/           # Admin-specific components
│   │   ├── auth/            # Authentication components
│   │   ���── ui/              # Base UI components
│   │   └── file-manager/    # File management components
│   ├── context/             # React context providers
│   ├── pages/               # Page components
│   ├── utils/               # Utility functions
│   └── hooks/               # Custom React hooks
├── server/                   # Express backend application
│   ├── routes/              # API route handlers
│   ├── middleware/          # Express middleware
│   ├── services/            # Business logic services
│   ├── db/                  # Database configuration
│   └── utils/               # Server utilities
├── shared/                   # Shared types and utilities
└── uploads/                  # File storage directory
```

## 🚀 Deployment

### Production Build
```bash
npm run build
npm start
```

### Docker Deployment
```bash
docker build -t addis-landholding .
docker run -p 8080:8080 addis-landholding
```

### Environment Setup
1. Set up production database
2. Configure Redis for session management
3. Set up email server for notifications
4. Configure cloud storage (optional)
5. Set up SSL certificates
6. Configure reverse proxy (Nginx)

## 🧪 Testing

```bash
# Run all tests
npm test

# Type checking
npm run typecheck

# Linting
npm run lint
```

## 📈 Monitoring & Maintenance

### Health Checks
- **Database Connection** monitoring
- **Redis Connection** status
- **File System** health
- **Memory Usage** tracking
- **Response Time** monitoring

### Backup Strategy
- **Automated Daily Backups**
- **Database Snapshots**
- **File Storage Backups**
- **Configuration Backups**

## 🤝 Support & Contact

For technical support or inquiries:

- **Technical Support**: `tech-support@addisababa.gov.et`
- **System Administrator**: `admin@addisababa.gov.et`
- **General Inquiries**: `info@addisababa.gov.et`

### Emergency Contacts
- **System Emergency**: `+251-11-XXX-XXXX`
- **Security Incidents**: `security@addisababa.gov.et`

## 📜 License

This system is proprietary software developed for the Addis Ababa City Administration. All rights reserved.

---

## 🔄 Version History

### v2.0.0 (Current)
- Enhanced security monitoring with geolocation
- Advanced analytics dashboard
- Multi-department support
- Real-time threat detection
- Improved file management

### v1.5.0
- Basic admin dashboard
- User management system
- File upload functionality
- Basic security features

---
#   w r o n g  
 #   f i r s t - d e p l o y  
 #   s p r i n g  
 #   1 s t m o d i f y  
 #   n e x t o n e  
 #   1 0 0  
 #   2 0 0  
 #   3 0 0  
 #   4 0 0  
 #   5 0 0  
 #   6 0 0  
 #   7 0 0  
 #   8 0 0  
 #   9 0 0  
 #   1 0 0 0  
 #   2 0 0 0  
 #   3 0 0 0  
 #   4 0 0 0  
 #   5 0 0 0  
 #   6 0 0 0  
 #   7 0 0 0  
 #   8 0 0 0  
 #   9 0 0 0  
 #   1 1  
 #   2 2  
 #   3 3  
 #   4 4  
 #   5 5  
 #   6 6  
 #   7 7  
 #   8 8  
 #   9 9  
 #   1 1 1  
 #   2 2 2  
 #   3 3 3  
 #   4 4 4  
 #   5 5 5  
 #   6 6 6  
 #   7 7 7  
 #   7 7 7  
 #   8 8 8  
 #   9 9 9  
 #   1 1 1 1  
 #   2 2 2 2  
 #   3 3 3 3  
 #   4 4 4 4  
 #   5 5 5 5  
 #   6 6 6 6  
 #   7 7 7 7  
 #   8 8 8 8  
 #   9 9 9 9  
 #   1 a  
 #   2 b  
 #   3 c  
 #   4 d  
 #   5 e  
 #   6 f  
 #   7 g  
 #   8 h  
 #   8 h  
 #   9 i  
 #   1 0 j  
 #   1 1 k  
 #   1 2 L  
 #   1 5 p  
 