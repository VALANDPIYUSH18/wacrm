using System;
using System.Windows.Forms;
using ORNATE.Business;

namespace ORNATE.Desktop
{
    public partial class BillingForm : BaseForm
    {
        private TextBox txtCustomerName;
        private TextBox txtItemRate;
        private TextBox txtItemWeight;
        private TextBox txtMakingCharges;
        private Label lblTotalBill;
        private Button btnGenerateBill;

        public BillingForm()
        {
            InitializeComponentCustom();
        }

        private void InitializeComponentCustom()
        {
            this.Text = "Ornate NX - Sales Billing & Invoicing";
            this.Size = new System.Drawing.Size(550, 420);

            var lblCust = new Label { Text = "Customer Name:", Location = new System.Drawing.Point(30, 30), AutoSize = true };
            txtCustomerName = new TextBox { Text = "Walk-in Customer", Location = new System.Drawing.Point(160, 27), Width = 220 };

            var lblWt = new Label { Text = "Net Weight (g):", Location = new System.Drawing.Point(30, 80), AutoSize = true };
            txtItemWeight = new TextBox { Text = "10.000", Location = new System.Drawing.Point(160, 77), Width = 120 };

            var lblRt = new Label { Text = "Gold Rate / g (₹):", Location = new System.Drawing.Point(30, 130), AutoSize = true };
            txtItemRate = new TextBox { Text = "6250.00", Location = new System.Drawing.Point(160, 127), Width = 120 };

            var lblMk = new Label { Text = "Making Charges (₹):", Location = new System.Drawing.Point(30, 180), AutoSize = true };
            txtMakingCharges = new TextBox { Text = "2000.00", Location = new System.Drawing.Point(160, 177), Width = 120 };

            btnGenerateBill = new Button { Text = "Calculate & Print Bill", Location = new System.Drawing.Point(160, 230), Width = 160, Height = 40, BackColor = System.Drawing.Color.LightSkyBlue };
            btnGenerateBill.Click += BtnGenerateBill_Click;

            lblTotalBill = new Label { Text = "Grand Total: ₹0.00", Location = new System.Drawing.Point(30, 300), AutoSize = true, Font = new System.Drawing.Font("Segoe UI", 12F, System.Drawing.FontStyle.Bold) };

            this.Controls.Add(lblCust);
            this.Controls.Add(txtCustomerName);
            this.Controls.Add(lblWt);
            this.Controls.Add(txtItemWeight);
            this.Controls.Add(lblRt);
            this.Controls.Add(txtItemRate);
            this.Controls.Add(lblMk);
            this.Controls.Add(txtMakingCharges);
            this.Controls.Add(btnGenerateBill);
            this.Controls.Add(lblTotalBill);
        }

        private void BtnGenerateBill_Click(object sender, EventArgs e)
        {
            try
            {
                decimal weight = decimal.Parse(txtItemWeight.Text);
                decimal rate = decimal.Parse(txtItemRate.Text);
                decimal making = decimal.Parse(txtMakingCharges.Text);

                decimal metalValue = weight * rate;
                decimal grandTotal = metalValue + making;

                lblTotalBill.Text = $"Grand Total: ₹{grandTotal:N2} (Metal: ₹{metalValue:N2} + Making: ₹{making:N2})";
                ShowSuccess($"Bill generated successfully for {txtCustomerName.Text}!\nGrand Total: ₹{grandTotal:N2}");
            }
            catch (Exception ex)
            {
                ShowError("Error generating bill: " + ex.Message);
            }
        }
    }
}
