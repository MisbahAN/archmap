using Shop.Models;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();
var api = app.MapGroup("/api");
app.MapGet("/ping", () => "pong");
api.MapPost("/orders", () => "ok").RequireAuthorization();
app.Run();
