using System;
using System.Data.SqlClient;
using ORNATE.Models;

namespace ORNATE.DataAccess
{
    public class ItemRepository
    {
        public static bool SaveItem(Item item)
        {
            string query = @"
                INSERT INTO Items (ItemCode, ItemName, Category, GrossWeight, StoneWeight, NetWeight, PurityTouch, FineWeight, MakingCharges, Rate, HuidNumber, IsActive)
                VALUES (@ItemCode, @ItemName, @Category, @GrossWeight, @StoneWeight, @NetWeight, @PurityTouch, @FineWeight, @MakingCharges, @Rate, @HuidNumber, @IsActive);
            ";

            var parameters = new SqlParameter[]
            {
                new SqlParameter("@ItemCode", item.ItemCode ?? "ITEM-" + DateTime.Now.Ticks.ToString().Substring(10)),
                new SqlParameter("@ItemName", item.ItemName ?? "Jewellery Item"),
                new SqlParameter("@Category", item.Category ?? "Gold"),
                new SqlParameter("@GrossWeight", item.GrossWeight),
                new SqlParameter("@StoneWeight", item.StoneWeight),
                new SqlParameter("@NetWeight", item.NetWeight),
                new SqlParameter("@PurityTouch", item.PurityTouch),
                new SqlParameter("@FineWeight", item.FineWeight),
                new SqlParameter("@MakingCharges", item.MakingCharges),
                new SqlParameter("@Rate", item.Rate),
                new SqlParameter("@HuidNumber", (object)item.HuidNumber ?? DBNull.Value),
                new SqlParameter("@IsActive", item.IsActive)
            };

            try
            {
                int rows = DatabaseConnectionFactory.ExecuteNonQuery(query, parameters);
                return rows > 0;
            }
            catch (Exception ex)
            {
                throw new Exception("Database save error: " + ex.Message);
            }
        }
    }
}
