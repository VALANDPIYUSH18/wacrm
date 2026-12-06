using System;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;

namespace ORNATE.Integrations
{
    public class WhatsAppService
    {
        private static readonly HttpClient httpClient = new HttpClient();
        private readonly string _accessToken;
        private readonly string _phoneNumberId;

        public WhatsAppService(string accessToken, string phoneNumberId)
        {
            _accessToken = accessToken;
            _phoneNumberId = phoneNumberId;
        }

        public async Task<bool> SendTextMessageAsync(string recipientPhone, string messageText)
        {
            try
            {
                string url = $"https://graph.facebook.com/v18.0/{_phoneNumberId}/messages";

                var payload = new
                {
                    messaging_product = "whatsapp",
                    to = recipientPhone,
                    type = "text",
                    text = new { body = messageText }
                };

                string jsonPayload = Newtonsoft.Json.JsonConvert.SerializeObject(payload);
                var content = new StringContent(jsonPayload, Encoding.UTF8, "application/json");

                httpClient.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", _accessToken);

                var response = await httpClient.PostAsync(url, content);
                return response.IsSuccessStatusCode;
            }
            catch (Exception ex)
            {
                Console.WriteLine("WhatsApp send error: " + ex.Message);
                return false;
            }
        }
    }
}
