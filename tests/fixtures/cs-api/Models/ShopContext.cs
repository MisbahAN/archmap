using Microsoft.EntityFrameworkCore;

namespace Shop.Models;

public class ShopContext : DbContext
{
    public DbSet<Item> Items { get; set; }
    public DbSet<Owner> Owners { get; set; }
}
