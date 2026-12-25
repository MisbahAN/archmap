public class CatalogItemService
{
    public Task Create(object item) => _httpService.HttpPost("catalog-items", item);
}
