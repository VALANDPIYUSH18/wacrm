namespace ORNATE.Business
{
    public static class JewelleryCalculationEngine
    {
        /// <summary>
        /// Calculates Net Weight by subtracting stone weight from gross weight.
        /// </summary>
        public static decimal CalculateNetWeight(decimal grossWeight, decimal stoneWeightGrams)
        {
            return grossWeight - stoneWeightGrams;
        }

        /// <summary>
        /// Calculates Fine Weight (Pure Gold/Silver) based on Net Weight and Purity (Touch %).
        /// Formula: (Net Weight * Purity) / 100
        /// </summary>
        public static decimal CalculateFineWeight(decimal netWeight, decimal purityTouch)
        {
            return (netWeight * purityTouch) / 100m;
        }

        /// <summary>
        /// Calculates Wastage Weight (Vand/Ghat) added to the item.
        /// Formula: Net Weight * (WastagePercentage / 100)
        /// </summary>
        public static decimal CalculateWastageWeight(decimal netWeight, decimal wastagePercentage)
        {
            return (netWeight * wastagePercentage) / 100m;
        }

        /// <summary>
        /// Calculates Total Pure Weight including wastage.
        /// </summary>
        public static decimal CalculateTotalPureWeight(decimal fineWeight, decimal wastageWeight)
        {
            return fineWeight + wastageWeight;
        }

        /// <summary>
        /// Calculates total making charges based on rate per gram or fixed amount.
        /// </summary>
        public static decimal CalculateMakingCharges(decimal netWeight, decimal ratePerGram, decimal fixedCharge = 0m, bool isFixed = false)
        {
            if (isFixed)
                return fixedCharge;

            return (netWeight * ratePerGram) + fixedCharge;
        }
    }
}
