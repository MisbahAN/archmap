using Microsoft.eShopWeb.Infrastructure;

var builder = WebApplication.CreateBuilder(args);
Dependencies.ConfigureServices(builder.Configuration, builder.Services);
var app = builder.Build();
app.MapGet("/api/catalog-items", () => "[]");
app.Run();
