using System;
using System.Configuration;
using System.Windows.Forms;
using ORNATE.DataAccess;

namespace ORNATE.Desktop
{
    static class Program
    {
        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            // Automatically configure DatabaseConnectionFactory from App.config connection string
            try
            {
                var connString = ConfigurationManager.ConnectionStrings["OrnateERPConnection"]?.ConnectionString;
                if (!string.IsNullOrEmpty(connString))
                {
                    DatabaseConnectionFactory.Initialize(connString);
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show("Warning: Could not initialize database connection from config. Error: " + ex.Message,
                    "Configuration Warning", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }

            // Launch the main ERP dashboard/form
            Application.Run(new MainForm());
        }
    }
}
