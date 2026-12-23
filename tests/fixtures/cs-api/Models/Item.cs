using System.Collections.Generic;

namespace Shop.Models
{
    public class Item
    {
        public int Id { get; set; }
        [Required]
        public string Name { get; set; }
        public string? Note { get; set; }
        public Owner Owner { get; set; }
    }

    public class Owner
    {
        public int OwnerId { get; set; }
        public List<Item> Items { get; set; }
    }

    public class Unrelated
    {
        public int Count { get; set; }
    }
}
