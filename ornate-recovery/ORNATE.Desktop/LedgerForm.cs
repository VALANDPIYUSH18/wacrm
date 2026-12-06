using System;
using System.Windows.Forms;

namespace ORNATE.Desktop
{
    public partial class LedgerForm : BaseForm
    {
        private TextBox txtAccountSearch;
        private ListBox lstAccounts;
        private Label lblBalance;

        public LedgerForm()
        {
            InitializeComponentCustom();
        }

        private void InitializeComponentCustom()
        {
            this.Text = "Ornate NX - Customer & Supplier Ledger Management";
            this.Size = new System.Drawing.Size(600, 420);

            var lblSearch = new Label { Text = "Search Account:", Location = new System.Drawing.Point(30, 25), AutoSize = true };
            txtAccountSearch = new TextBox { Location = new System.Drawing.Point(140, 22), Width = 200 };
            txtAccountSearch.TextChanged += (s, e) => { /* Filter logic placeholder */ };

            lstAccounts = new ListBox { Location = new System.Drawing.Point(30, 70), Width = 310, Height = 250 };
            lstAccounts.Items.AddRange(new object[] {
                "M/s R.K. Jewellers (Supplier) - Bal: ₹1,50,000 DR",
                "Shreeji Gold & Bullion (Supplier) - Bal: ₹45,000 CR",
                "Patel Rajesh Kumar (Customer) - Bal: ₹12,500 DR",
                "Shah Mehta & Co. (Customer) - Bal: ₹0.00"
            });

            lblBalance = new Label { Text = "Select an account to view ledger summary.", Location = new System.Drawing.Point(360, 70), AutoSize = true, Font = new System.Drawing.Font("Segoe UI", 9.5F, System.Drawing.FontStyle.Italic) };

            lstAccounts.SelectedIndexChanged += (s, e) => {
                if (lstAccounts.SelectedItem != null)
                {
                    lblBalance.Text = $"Ledger Summary:\n\nAccount: {lstAccounts.SelectedItem}\nLast Transaction: Paid via Bank\nStatus: Active";
                }
            };

            this.Controls.Add(lblSearch);
            this.Controls.Add(txtAccountSearch);
            this.Controls.Add(lstAccounts);
            this.Controls.Add(lblBalance);
        }
    }
}
