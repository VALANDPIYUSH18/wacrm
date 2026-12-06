-- ============================================================
-- ORNATE NX JEWELLERY ERP - MSSQL DATABASE SETUP SCRIPT
-- Run this script in Microsoft SQL Server Management Studio (SSMS)
-- ============================================================

IF NOT EXISTS (SELECT * FROM sys.databases WHERE name = 'OrnateERP_Recovery')
BEGIN
    CREATE DATABASE OrnateERP_Recovery;
END
GO

USE OrnateERP_Recovery;
GO

-- 1. COMPANIES / BRANCHES TABLE
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Companies')
BEGIN
    CREATE TABLE Companies (
        CompanyId INT IDENTITY(1,1) PRIMARY KEY,
        CompanyName NVARCHAR(150) NOT NULL,
        GstNumber NVARCHAR(20) NULL,
        Address NVARCHAR(300) NULL,
        Phone NVARCHAR(30) NULL,
        CreatedAt DATETIME DEFAULT GETDATE()
    );
END
GO

-- 2. ACCOUNTS / CUSTOMERS & SUPPLIERS LEDGER
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Accounts')
BEGIN
    CREATE TABLE Accounts (
        AccountId INT IDENTITY(1,1) PRIMARY KEY,
        AccountName NVARCHAR(150) NOT NULL,
        AccountType NVARCHAR(50) NOT NULL, -- 'Customer', 'Supplier', 'Bank', 'Expense'
        MobileNumber NVARCHAR(20) NULL,
        Email NVARCHAR(100) NULL,
        City NVARCHAR(100) NULL,
        OpeningBalance DECIMAL(18,2) DEFAULT 0.00,
        CreatedAt DATETIME DEFAULT GETDATE()
    );
END
GO

-- 3. ITEM / PRODUCT MASTER
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Items')
BEGIN
    CREATE TABLE Items (
        ItemId INT IDENTITY(1,1) PRIMARY KEY,
        ItemCode NVARCHAR(50) NOT NULL UNIQUE,
        ItemName NVARCHAR(150) NOT NULL,
        Category NVARCHAR(100) NOT NULL, -- 'Gold', 'Silver', 'Diamond', 'Platinum'
        GrossWeight DECIMAL(18,3) DEFAULT 0.000,
        StoneWeight DECIMAL(18,3) DEFAULT 0.000,
        NetWeight DECIMAL(18,3) DEFAULT 0.000,
        PurityTouch DECIMAL(5,2) DEFAULT 0.00, -- e.g. 91.60 for 22k
        FineWeight DECIMAL(18,3) DEFAULT 0.000,
        MakingCharges DECIMAL(18,2) DEFAULT 0.00,
        Rate DECIMAL(18,2) DEFAULT 0.00,
        HuidNumber NVARCHAR(50) NULL,
        IsActive BIT DEFAULT 1,
        CreatedAt DATETIME DEFAULT GETDATE()
    );
END
GO

-- 4. VOUCHERS / BILLING TRANSACTIONS
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Vouchers')
BEGIN
    CREATE TABLE Vouchers (
        VoucherId INT IDENTITY(1,1) PRIMARY KEY,
        VoucherNo NVARCHAR(50) NOT NULL UNIQUE,
        VoucherType NVARCHAR(30) NOT NULL, -- 'Sales', 'Purchase', 'SalesReturn', 'Receipt'
        AccountId INT FOREIGN KEY REFERENCES Accounts(AccountId),
        VoucherDate DATE DEFAULT GETDATE(),
        SubTotal DECIMAL(18,2) DEFAULT 0.00,
        Discount DECIMAL(18,2) DEFAULT 0.00,
        TaxAmount DECIMAL(18,2) DEFAULT 0.00,
        GrandTotal DECIMAL(18,2) DEFAULT 0.00,
        Narration NVARCHAR(500) NULL,
        CreatedAt DATETIME DEFAULT GETDATE()
    );
END
GO

-- 5. VOUCHER DETAILS (LINE ITEMS)
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'VoucherDetails')
BEGIN
    CREATE TABLE VoucherDetails (
        DetailId INT IDENTITY(1,1) PRIMARY KEY,
        VoucherId INT FOREIGN KEY REFERENCES Vouchers(VoucherId) ON DELETE CASCADE,
        ItemId INT FOREIGN KEY REFERENCES Items(ItemId),
        Quantity INT DEFAULT 1,
        GrossWeight DECIMAL(18,3) DEFAULT 0.000,
        NetWeight DECIMAL(18,3) DEFAULT 0.000,
        PurityTouch DECIMAL(5,2) DEFAULT 0.00,
        FineWeight DECIMAL(18,3) DEFAULT 0.000,
        Rate DECIMAL(18,2) DEFAULT 0.00,
        Amount DECIMAL(18,2) DEFAULT 0.00
    );
END
GO

PRINT 'OrnateERP_Recovery database and tables created successfully!';
GO
