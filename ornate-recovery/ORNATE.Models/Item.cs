using System;

namespace ORNATE.Models
{
    public class Item
    {
        public int ItemId { get; set; }
        public string ItemCode { get; set; }
        public string ItemName { get; set; }
        public string Category { get; set; }
        public decimal GrossWeight { get; set; }
        public decimal StoneWeight { get; set; }
        public decimal NetWeight { get; set; }
        public decimal PurityTouch { get; set; }
        public decimal FineWeight { get; set; }
        public decimal MakingCharges { get; set; }
        public decimal Rate { get; set; }
        public decimal TotalAmount { get; set; }
        public string HuidNumber { get; set; }
        public bool IsActive { get; set; } = true;
    }
}
