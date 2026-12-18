# VirtualBox experiment: two Ubuntu VMs, one per service, on a host-only network.
# Each VM can run its service natively under systemd or in Docker (vm/mode.sh).
# Create the credentials first with `npm run vm:init`. See docs/vm.md.
VMS = { "cloud" => "192.168.56.10", "edge" => "192.168.56.11" }

Vagrant.configure("2") do |config|
  config.vm.box = "bento/ubuntu-24.04"
  config.vm.box_check_update = false

  # Cloud is defined first so `vagrant up` starts it before the edge.
  VMS.each do |role, ip|
    config.vm.define role do |node|
      node.vm.hostname = "#{role}-vm"
      node.vm.network "private_network", ip: ip
      node.vm.provider "virtualbox" do |vb|
        vb.name = "kidney-lab-#{role}"
        vb.cpus = 2
        vb.memory = 1536
      end
      node.vm.provision "shell", path: "vm/provision.sh", args: [role, VMS["cloud"]]
    end
  end
end
