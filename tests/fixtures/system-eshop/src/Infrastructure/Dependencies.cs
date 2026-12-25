using Microsoft.EntityFrameworkCore;

namespace Microsoft.eShopWeb.Infrastructure;

public static class Dependencies
{
    public static void ConfigureServices(IConfiguration configuration, IServiceCollection services)
    {
        services.AddDbContext<CatalogContext>(c =>
            c.UseSqlServer(configuration.GetConnectionString("CatalogConnection")));
    }
}

public class CatalogContext : DbContext
{
}
