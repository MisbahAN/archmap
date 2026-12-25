using Microsoft.eShopWeb.Infrastructure;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddControllersWithViews();
Dependencies.ConfigureServices(builder.Configuration, builder.Services);
var app = builder.Build();
app.MapDefaultControllerRoute();
app.Run();
