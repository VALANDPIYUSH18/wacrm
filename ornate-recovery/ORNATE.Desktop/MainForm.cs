using System;
using System.Windows.Forms;
using ORNATE.Business;
using ORNATE.DataAccess;
using ORNATE.Models;

namespace ORNATE.Desktop
{
    public partial class MainForm : BaseForm
    {
        private TextBox txtItemName;
        private TextBox txtGross;
        private TextBox txtStone;
        private TextBox txtPurity;
        private TextBox txtMakingCharges;
        private TextBox txtRate;
        private Label lblResult;
        private Button btnCalculate;
        private Button btnSave;

        public MainForm()
        {
            InitializeComponentCustom();
        }

        private void InitializeComponentCustom()
        {
            this.Text = "Ornate NX Jewellery ERP - Item Entry & MSSQL Save";
            this.Size = new System.Drawing.Size(620, 480);

            var lblName = new Label { Text = "Item Name / Desc:", Location = new System.Drawing.Point(30, 25), AutoSize = true };
            txtItemName = new TextBox { Text = "22K Gold Bangles", Location = new System.Drawing.Point(160, 22), Width = 200 };

            var lblGross = new Label { Text = "Gross Weight (g):", Location = new System.Drawing.Point(30, 65), AutoSize = true };
            txtGross = new TextBox { Text = "25.500", Location = new System.Drawing.Point(160, 62), Width = 120 };

            var lblStone = new Label { Text = "Stone Weight (g):", Location = new System.Drawing.Point(30, 105), AutoSize = true };
            txtStone = new TextBox { Text = "1.200", Location = new System.Drawing.Point(160, 102), Width = 120 };

            var lblPurity = new Label { Text = "Purity Touch (%):", Location = new System.Drawing.Point(30, 145), AutoSize = true };
            txtPurity = new TextBox { Text = "91.60", Location = new System.Drawing.Point(160, 142), Width = 120 };

            var lblMaking = new Label { Text = "Making Charges (₹):", Location = new System.Drawing.Point(30, 185), AutoSize = true };
            txtMakingCharges = new TextBox { Text = "1500.00", Location = new System.Drawing.Point(160, 182), Width = 120 };

            var lblRate = new Label { Text = "Gold Rate / g (₹):", Location = new System.Drawing.Point(30, 225), AutoSize = true };
            txtRate = new TextBox { Text = "6250.00", Location = new System.Drawing.Point(160, 222), Width = 120 };

            btnCalculate = new Button { Text = "Calculate", Location = new System.Drawing.Point(160, 265), Width = 100, Height = 35 };
            btnCalculate.Click += BtnCalculate_Click;

            btnSave = new Button { Text = "Save to MSSQL", Location = new System.Drawing.Point(270, 265), Width = 130, Height = 35, BackColor = System.Drawing.Color.LightGreen };
            btnSave.Click += BtnSave_Click;

            lblResult = new Label { Text = "Net: 0.000g | Fine: 0.000g | Total Est: ₹0.00", Location = new System.Drawing.Point(30, 330), AutoSize = true, Font = new System.Drawing.Font("Segoe UI", 10.5F, System.Drawing.FontStyle.Bold) };

            this.Controls.Add(lblName);
            this.Controls.Add(txtItemName);
            this.Controls.Add(lblGross);
            this.Controls.Add(txtGross);
            this.Controls.Add(lblStone);
            this.Controls.Add(txtStone);
            this.Controls.Add(lblPurity);
            this.Controls.Add(txtPurity);
            this.Controls.Add(lblMaking);
            this.Controls.Add(txtMakingCharges);
            this.Controls.Add(lblRate);
            this.Controls.Add(txtRate);
            this.Controls.Add(btnCalculate);
            this.Controls.Add(btnSave);
            this.Controls.Add(lblResult);
        }

        private void BtnCalculate_Click(object sender, EventArgs e)
        {
            try
            {
                decimal gross = decimal.Parse(txtGross.Text);
                decimal stone = decimal.Parse(txtStone.Text);
                decimal purity = decimal.Parse(txtPurity.Text);
                decimal making = decimal.Parse(txtMakingCharges.Text);
                decimal rate = decimal.Parse(txtRate.Text);

                decimal net = JewelleryCalculationEngine.CalculateNetWeight(gross, stone);
                decimal fine = JewelleryCalculationEngine.CalculateFineWeight(net, purity);
                decimal total = (fine * rate) + making;

                lblResult.Text = $"Net: {net:N3}g | Fine: {fine:N3}g | Total: ₹{total:N2}";
            }
            catch (Exception ex)
            {
                ShowError("Invalid input values. Error: " + ex.Message);
            }
        }

        private void BtnSave_Click(object sender, EventArgs e)
        {
            try
            {
                decimal gross = decimal.Parse(txtGross.Text);
                decimal stone = decimal.Parse(txtStone.Text);
                decimal purity = decimal.Parse(txtPurity.Text);
                decimal making = decimal.Parse(txtMakingCharges.Text);
                decimal rate = decimal.Parse(txtRate.Text);

                decimal net = JewelleryCalculationEngine.CalculateNetWeight(gross, stone);
                decimal fine = JewelleryCalculationEngine.CalculateFineWeight(net, purity);

                var item = new Item
                {
                    ItemCode = "ORCA-" + DateTime.Now.ToString("yyMMddHHmmss"),
                    ItemName = txtItemName.Text,
                    Category = "Gold",
                    GrossWeight = gross,
                    StoneWeight = stone,
                    NetWeight = net,
                    PurityTouch = purity,
                    FineWeight = fine,
                    MakingCharges = making,
                    Rate = rate,
                    HuidNumber = "HUID" + new Random().Next(100000, 999999),
                    IsActive = true
                };

                bool success = ItemRepository.SaveItem(item);
                if (success)
                {
                    ShowSuccess($"Item '{item.ItemName}' saved successfully to Microsoft SQL Server!\nItem Code: {item.ItemCode}\nFine Weight: {item.FineWeight:N3}g");
                }
            }
            catch (Exception ex)
            {
                ShowError("Failed to save to database. Make sure SQL Server is running and schema is executed.\n\nDetails: " + ex.Message);
            }
        }
    }
}
